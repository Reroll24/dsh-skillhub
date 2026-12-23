import { homedir } from 'node:os'
import { join } from 'node:path'
import { symbols, type Context, type Volatile } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-settings'
import type { SkillProviderControl } from '@deepseek-ai/dsh-skill'
import z from '@deepseek-ai/schemastery'
import { McpHub } from './mcp.ts'
import { installMcpVisibility } from './mcp-runtime.ts'
import { SkillHub } from './hub.ts'
import { handleSkillHubHttp, type SkillHubConfigPatch } from './http.ts'
import { createSkillHubProvider } from './provider.ts'

export const name = 'dsh-skillhub'
export const inject = ['skills', 'webServer', 'connection', 'tools', 'agents']

export interface Config {
  /** Profile field. A settings edit is stored immediately and read on the next Host load. */
  enabled: Volatile<boolean>
  /**
   * Opt in to discovering workspace-local skills under the current project
   * root's `.dsh/skills` and `.agents/skills` directories. Off by default:
   * ADR 0001 scopes SkillHub to installed user homes unless this is enabled.
   */
  includeWorkspaceSkills: Volatile<boolean>
  /**
   * Temporary debugging option: show the project-skill label next to
   * workspace-local skills. Defaults to true to preserve the current UI.
   */
  showProjectSkillTag: Volatile<boolean>
  /**
   * Temporary debugging option: text shown inside the project-skill label.
   * Empty falls back to the current UI locale's default label.
   */
  projectSkillTagText: Volatile<string>
}

export const Config = z.object({
  enabled: z.boolean().default(true).volatile(),
  includeWorkspaceSkills: z.boolean().default(false)
    .description('Manage workspace-local skills in the current project (.dsh/skills and .agents/skills)')
    .volatile(),
  showProjectSkillTag: z.boolean().default(true)
    .description('Show the project-skill label next to workspace-local skills (temporary debugging option)')
    .volatile(),
  projectSkillTagText: z.string().default('')
    .description('Text shown inside the project-skill label (temporary debugging option; empty uses the default)')
    .volatile(),
})

function env(name: string): string | undefined {
  const value = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[name]
  return value
}

function defaultAgentHome(): string {
  return join(env('DSH_AGENTS_HOME') ?? join(homedir(), '.agents'), 'skills')
}

function defaultDshHome(): string {
  return join(env('DSH_HOME') ?? join(homedir(), '.dsh'), 'skills')
}

function defaultStoreDir(): string {
  return join(env('DSH_HOME') ?? join(homedir(), '.dsh'), 'skillhub')
}

type HostRequest = Parameters<ReturnType<typeof handleSkillHubHttp>>[0]
type HostRejection = 401 | 403 | 503
type ConfigEditorLike = {
  edit(
    entry: unknown,
    change: (current: Record<string, unknown>) => Record<string, unknown>,
  ): Promise<void>
}

interface ConnectionAuth {
  admit?: (request: HostRequest) => { readonly rejection?: HostRejection; readonly peer?: unknown }
  requestRejection?: (request: HostRequest) => 401 | 403 | undefined
}

/**
 * 0.3.0-rc.1 removed `requestRejection`. `admit` returns `{ rejection: 401 | 403 | 503 } | { peer }`.
 * Cordis serves `connection.authentication` through the traceable `connection` proxy, so calling
 * `admit` on that proxy throws unless this plugin injects a service 0.2.2 does not have.
 * The raw service keeps the field captured by the connection plugin. 0.2.2 still has
 * `requestRejection` as a wrapper over `admit` when `admit` itself is absent.
 */
function connectionAuth(ctx: Context): ConnectionAuth | undefined {
  const traced = ctx.get('connection') as (ConnectionAuth & { [symbols.original]?: ConnectionAuth }) | undefined
  if (traced === undefined) return undefined
  return traced[symbols.original] ?? traced
}

function hostRejection(connection: ConnectionAuth | undefined, request: HostRequest): HostRejection | undefined {
  if (connection === undefined) return 401
  if (typeof connection.admit === 'function') {
    const rejection = connection.admit(request)?.rejection
    if (rejection === 401 || rejection === 403 || rejection === 503) return rejection
    return undefined
  }
  if (typeof connection.requestRejection === 'function') return connection.requestRejection(request)
  return 401
}

export function apply(ctx: Context, config: Config) {
  console.log('[my-plugins/dsh-skillhub] loaded')
  // The settings page stays registered when the plugin is disabled so the
  // enabled field can be turned back on. The running fiber reads it once.
  ctx.inject(['settings'], settingsCtx => {
    settingsCtx.effect(() => settingsCtx.settings.configure({ auto: true }, ctx.fiber))
  })
  if (config.enabled.get() === false) {
    console.log('[my-plugins/dsh-skillhub] disabled; provider, http, and hooks skipped')
    return
  }
  const hub = new SkillHub({
    agentHome: defaultAgentHome(),
    dshHome: defaultDshHome(),
    storeDir: defaultStoreDir(),
    includeWorkspaceSkills: () => config.includeWorkspaceSkills.get() === true,
    showProjectSkillTag: () => config.showProjectSkillTag?.get() !== false,
    projectSkillTagText: () => config.projectSkillTagText?.get() ?? '',
  })
  let control: SkillProviderControl | undefined
  ctx.skills.registerProvider((next) => {
    control = next
    return createSkillHubProvider(hub)
  })
  const mcp = installMcpVisibility(ctx, new McpHub({ storeDir: defaultStoreDir() }))
  const invalidate = () => { control?.invalidate() }
  // includeWorkspaceSkills is a volatile profile field: the Loader commits the
  // new value into the existing reference without remounting this plugin.
  // Clear cached provider catalogs so the next read rescans workspace roots.
  const onVolatileUpdate = ctx.on.bind(ctx) as (
    event: string,
    listener: (paths: readonly (readonly string[])[]) => void,
  ) => () => void
  ctx.effect(() => onVolatileUpdate('loader/volatile-update', (paths) => {
    if (paths.some(path => path.length === 1 && path[0] === 'includeWorkspaceSkills')) invalidate()
  }), 'dsh-skillhub live config invalidation')
  let configWrites: Promise<void> = Promise.resolve()
  const updateConfig = (patch: SkillHubConfigPatch): Promise<void> => {
    // Serialize read-modify-write patches so two quick settings changes cannot
    // overwrite each other with an older config snapshot.
    const next = configWrites.catch(() => undefined).then(async () => {
      const entry = (ctx.fiber as unknown as { entry?: unknown }).entry
      const editor = (ctx.get as unknown as (name: string) => unknown)('configEditor') as ConfigEditorLike | undefined
      if (entry === undefined || editor === undefined) throw new Error('Configuration cannot be saved in this profile')
      await editor.edit(entry, current => ({ ...current, ...patch }))
    })
    configWrites = next.catch(() => undefined)
    return next
  }
  const connection = connectionAuth(ctx)
  const handler = handleSkillHubHttp(hub, invalidate, request => hostRejection(connection, request), mcp, updateConfig)
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/skillhub',
    // 0.3.0 defaults unnamed routes to required auth and answers before the handler.
    // Anonymous keeps the host trust check, then hostRejection applies connection.admit
    // so the client still receives JSON. 0.2.2 ignores this field.
    auth: 'anonymous',
    handler: (req, res) => { void handler(req, res) },
  }), 'dsh-skillhub http')
  const attached = new WeakSet<object>()
  const attach = (payload: unknown) => {
    const agent = (payload as { agent?: object } | undefined)?.agent
    if (agent === undefined || attached.has(agent)) return
    attached.add(agent)
    attachAgentProvider(ctx, hub, payload)
  }
  ctx.effect(() => {
    const onCreated = ctx.on.bind(ctx) as (event: string, listener: (payload: unknown) => void) => () => void
    return onCreated('agent/created', attach)
  }, 'dsh-skillhub agent provider')
  const agents = ctx.get('agents') as { list(): object[] } | undefined
  for (const agent of agents?.list() ?? []) attach({ agent })
  console.log('[my-plugins/dsh-skillhub] http /skillhub')
}

/** Chat identity of one created agent, for the provider registered under it. */
function sessionIdOfAgent(agent: { id?: string; session?: { id?: string; header?: { id?: string } } }): string | undefined {
  if (typeof agent.session?.id === 'string') return agent.session.id
  if (typeof agent.session?.header?.id === 'string') return agent.session.header.id
  return typeof agent.id === 'string' && agent.id !== '' ? agent.id : undefined
}

export function attachAgentProvider(
  owner: Context,
  hub: SkillHub,
  payload: unknown,
): void {
  if (typeof payload !== 'object' || payload === null) return
  const agent = (payload as {
    agent?: { id?: string; ctx?: Context; session?: { id?: string; header?: { id?: string; cwd?: string } } }
  }).agent
  if (agent === undefined) return
  const agentCtx = agent.ctx
  if (agentCtx === undefined) return
  try {
    const skills = agentCtx.get('skills') as Context['skills'] | undefined
    if (skills === undefined || typeof skills.registerProvider !== 'function') return
    // Bind this agent's chat into its provider: the registry reads with the
    // agent's own context as the scope, and resolving the chat from inside that
    // value is not reliable for every caller shape. This registration serves
    // exactly one agent, so its Chat layer can be applied unconditionally.
    const sessionId = sessionIdOfAgent(agent)
    // Older releases left a provider owned only by the agent across Host HMR.
    // A separate public registration outranks that legacy provider for the same
    // disk skills, without touching private registry state or other plugins.
    // Both the plugin and the agent now own the exact disposer.
    owner.effect(() => agentCtx.effect(() => skills.registerProvider(() => {
      const current = createSkillHubProvider(hub, sessionId)
      const name = 'skillhub-propagation'
      return {
        ...current,
        name,
        async list(options) {
          const result = await current.list(options)
          if (!Array.isArray(result)) return result
          return result.map(candidate => ({ ...candidate, provider: name, rank: (candidate.rank ?? 350) - 2 }))
        },
      }
    }), 'dsh-skillhub scoped propagation'), 'dsh-skillhub agent provider')
  } catch (error) {
    console.error('[dsh-skillhub] agent provider failed', error)
  }
}
