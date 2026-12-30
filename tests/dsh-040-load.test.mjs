import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtemp, mkdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { Context, Service } from '@deepseek-ai/cordis'
import { ConnectionAuthentication, HostConnectionService, Peer } from '@deepseek-ai/dsh-client-connection'
import { SkillRegistry } from '@deepseek-ai/dsh-skill'
import { apply, inject, name } from '../lib/dsh-skillhub.js'

const require = createRequire(import.meta.url)

class RecordingWebServer extends Service {
  routes = []
  host = '127.0.0.1'
  protocol = 'http:'
  constructor(ctx) {
    super(ctx, 'webServer')
  }
  register(route) {
    this.routes.push(route)
    return () => {
      const index = this.routes.indexOf(route)
      if (index >= 0) this.routes.splice(index, 1)
    }
  }
}

class ToolCatalog extends Service {
  calls = []
  constructor(ctx) {
    super(ctx, 'tools')
  }
  getAll(scope) {
    this.calls.push(scope)
    return []
  }
  schemas() {
    throw new Error('0.4.0-rc.2 lists tools with getAll()')
  }
  get() {
    return undefined
  }
  restrict() {
    return () => {}
  }
  guard() {
    return () => {}
  }
}

class AgentRegistry extends Service {
  constructor(ctx) {
    super(ctx, 'agents')
  }
  list() {
    return []
  }
}

function request(path) {
  const req = Readable.from([])
  req.method = 'GET'
  req.url = path
  req.headers = { host: '127.0.0.1' }
  return req
}

function response() {
  const result = { status: 0, body: '' }
  return {
    result,
    writeHead(status) { result.status = status },
    end(body) { result.body = String(body) },
  }
}

test('official 0.4.0-rc.2 checker accepts this manifest on 0.4.0-rc.1+ and older lines', async () => {
  const boot = dirname(require.resolve('@deepseek-ai/dsh-app-boot/package.json'))
  const bootManifest = JSON.parse(readFileSync(join(boot, 'package.json'), 'utf8'))
  assert.equal(bootManifest.version, '0.4.0-rc.2')
  // Node refuses to strip TypeScript that lives under node_modules, so load the
  // published checker source from a temp copy. It imports only semver.
  const dir = await mkdtemp(join(tmpdir(), 'skillhub-compat-'))
  await mkdir(join(dir, 'src'))
  await writeFile(join(dir, 'src/plugin-compatibility.ts'), await readFile(join(boot, 'src/plugin-compatibility.ts')))
  await writeFile(join(dir, 'package.json'), JSON.stringify({ version: bootManifest.version, type: 'module' }))
  await mkdir(join(dir, 'node_modules'))
  await symlink(dirname(require.resolve('semver/package.json')), join(dir, 'node_modules/semver'), 'dir')
  const { evaluatePluginCompatibility, getDshRuntimeVersion } = await import(pathToFileURL(join(dir, 'src/plugin-compatibility.ts')))
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(getDshRuntimeVersion(), '0.4.0-rc.2')
  for (const version of ['0.2.2-rc.1', '0.2.2-rc.5', '0.2.2', '0.3.0-rc.1', '0.3.0', '0.4.0-rc.1', '0.4.0-rc.2', '0.4.0']) {
    assert.equal(evaluatePluginCompatibility(manifest, {}, version), undefined, version)
  }
  for (const version of ['0.2.2-alpha.1', '0.2.3', '0.3.0-alpha.1', '0.3.1-alpha.1', '0.4.0-alpha.1', '0.4.1-0', '0.4.1-alpha.1']) {
    const rejected = evaluatePluginCompatibility(manifest, {}, version)
    assert.equal(rejected?.requirements['engines.dsh'], manifest.engines.dsh, version)
  }
})

test('0.4.0-rc.2 connection exposes admit and web routes default to required auth', () => {
  assert.equal(typeof HostConnectionService.prototype.admit, 'function')
  assert.equal(Object.hasOwn(HostConnectionService.prototype, 'requestRejection'), false)
  const web = readFileSync(require.resolve('@deepseek-ai/dsh-host-webserver'), 'utf8')
  assert.match(web, /auth \?\? "required"/)
  const skill = JSON.parse(readFileSync(require.resolve('@deepseek-ai/dsh-skill/package.json'), 'utf8'))
  assert.equal(skill.version, '0.4.0-rc.2')
  assert.equal(skill.peerDependencies['@deepseek-ai/cordis'], '~4.3.0')
})

test('built plugin loads on Cordis 4.3 with the 0.4.0-rc.2 skill and connection services', async () => {
  const root = await mkdtemp(join(tmpdir(), 'skillhub-040-'))
  const previousHome = process.env.DSH_HOME
  const previousAgents = process.env.DSH_AGENTS_HOME
  process.env.DSH_HOME = join(root, 'dsh')
  process.env.DSH_AGENTS_HOME = join(root, 'agents')
  await mkdir(join(root, 'agents', 'skills', 'demo'), { recursive: true })
  await mkdir(join(root, 'dsh', 'skills'), { recursive: true })
  await writeFile(join(root, 'agents', 'skills', 'demo', 'SKILL.md'), '---\nname: demo\ndescription: headless\n---\nbody\n')
  await mkdir(join(root, 'repo', '.git'), { recursive: true })
  await mkdir(join(root, 'repo', '.agents', 'skills', 'local'), { recursive: true })
  await writeFile(join(root, 'repo', '.agents', 'skills', 'local', 'SKILL.md'), '---\nname: local\ndescription: workspace\n---\nbody\n')
  let workspaceSkills = false
  const ctx = new Context()
  try {
    assert.equal(name, 'dsh-skillhub')
    assert.deepEqual(inject, ['skills', 'webServer', 'connection', 'tools', 'agents'])
    await ctx.plugin(SkillRegistry)
    await ctx.plugin(RecordingWebServer)
    await ctx.plugin(ConnectionAuthentication)
    await ctx.plugin({
      inject: ['webServer', 'connection.authentication'],
      apply(inner) { new HostConnectionService(inner, []) },
    })
    await ctx.plugin(ToolCatalog)
    await ctx.plugin(AgentRegistry)
    await ctx.plugin({ name, inject, apply }, {
      enabled: { get: () => true },
      includeWorkspaceSkills: { get: () => workspaceSkills },
    })

    const route = ctx.webServer.routes.find(item => item.path === '/skillhub')
    assert.equal(route.kind, 'prefix')
    assert.equal(route.auth, 'anonymous')
    const listed = await ctx.skills.list()
    assert.equal(listed.some(skill => skill.name === 'demo' && skill.provider === 'skillhub'), true)
    const workspace = join(root, 'repo')
    const before = await ctx.skills.list({ cwd: workspace })
    assert.equal(before.some(skill => skill.name === 'local'), false)

    // A volatile profile edit updates the existing reference without
    // remounting the plugin; the change must invalidate cached catalogs.
    workspaceSkills = true
    ctx.emit('loader/volatile-update', [['includeWorkspaceSkills']])
    const after = await ctx.skills.list({ cwd: workspace })
    assert.equal(after.some(skill => skill.name === 'local' && skill.provider === 'skillhub'), true)

    const denied = response()
    await route.handler(request('/skillhub/catalog'), denied)
    assert.equal(denied.result.status, 401, denied.result.body)
    assert.deepEqual(JSON.parse(denied.result.body), { error: 'unauthorized' })

    const failing = ctx.get('connection.authentication').register({
      authenticate() { throw new Error('provider down') },
    })
    const unavailable = response()
    await route.handler(request('/skillhub/catalog'), unavailable)
    assert.equal(unavailable.result.status, 503)
    assert.deepEqual(JSON.parse(unavailable.result.body), { error: 'authentication unavailable' })
    failing()

    ctx.get('connection.authentication').register({
      authenticate() { return new Peer(ctx, { principal: { kind: 'owner' } }) },
    })
    const catalog = response()
    await route.handler(request('/skillhub/mcp/catalog'), catalog)
    assert.equal(catalog.result.status, 200)
    assert.deepEqual(ctx.tools.calls, [undefined])
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    if (previousAgents === undefined) delete process.env.DSH_AGENTS_HOME
    else process.env.DSH_AGENTS_HOME = previousAgents
  }
})
