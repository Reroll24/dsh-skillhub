import assert from 'node:assert/strict'
import { existsSync, lstatSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkPackage } from '../scripts/check-package.mjs'
import { SkillHub } from '../lib/types/hub.js'
import { handleSkillHubHttp } from '../lib/types/http.js'
import { McpHub } from '../lib/types/mcp.js'
import { en, zh } from '../src/client/locales.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = rel => readFileSync(join(root, rel), 'utf8')
const listFiles = (rel, ext) =>
  readdirSync(join(root, rel))
    .filter(name => ext.some(suffix => name.endsWith(suffix)))
    .map(name => `${rel}/${name}`)

function tempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function writeSkill(dir, name, description = `${name} desc`) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'SKILL.md'), `---\nname: ${name}\ndescription: ${description}\n---\nBody\n`)
}

test('ADR 0001: SkillHub.catalog scans only Agent home and DSH home, never workspace .dsh/skills or .agents/skills', t => {
  const dir = tempDir(t, 'skillhub-adr0001-')
  const agentHome = join(dir, 'agent-skills')
  const dshHome = join(dir, 'dsh-skills')
  const folder = join(dir, 'workspace')
  writeSkill(join(agentHome, 'installed-agent'), 'installed-agent')
  writeSkill(join(dshHome, 'installed-dsh'), 'installed-dsh')
  writeSkill(join(folder, '.dsh', 'skills', 'repo-dsh-skill'), 'repo-dsh-skill')
  writeSkill(join(folder, '.agents', 'skills', 'repo-agent-skill'), 'repo-agent-skill')
  const hub = new SkillHub({ agentHome, dshHome, storeDir: join(dir, 'store') })
  const catalog = hub.catalog({ layer: 'project', folder, resolved: true })
  assert.deepEqual(catalog.inventory.map(s => s.name).sort(), ['installed-agent', 'installed-dsh'])
})

test('ADR 0002: Project visibility for Skills and MCP is stored under storeDir and never writes into workspace folder', t => {
  const dir = tempDir(t, 'skillhub-adr0002-')
  const agentHome = join(dir, 'agent')
  const dshHome = join(dir, 'dsh')
  const storeDir = join(dir, 'store')
  const folder = join(dir, 'workspace')
  writeSkill(join(agentHome, 'alpha'), 'alpha')
  mkdirSync(dshHome, { recursive: true })
  mkdirSync(folder, { recursive: true })

  const hub = new SkillHub({ agentHome, dshHome, storeDir })
  hub.toggle({ layer: 'project', folder, target: { kind: 'skill', id: 'agent:alpha/SKILL.md', on: false } })
  const mcp = new McpHub({ storeDir })
  mcp.toggle({ layer: 'project', folder, server: 'demo', on: false })

  assert.deepEqual(readdirSync(folder), [], 'workspace folder must remain completely untouched')
  assert.equal(readdirSync(join(storeDir, 'projects')).length, 1)
  assert.equal(readdirSync(join(storeDir, 'mcp-projects')).length, 1)
})

test('ADR 0005: SkillHub.install links packs via symlink/junction without copying files and rejects duplicates', t => {
  const dir = tempDir(t, 'skillhub-adr0005-')
  const agentHome = join(dir, 'agent')
  const dshHome = join(dir, 'dsh')
  const sourcePack = join(dir, 'upstream', 'my-pack')
  writeSkill(join(sourcePack, 'first'), 'first')
  const hub = new SkillHub({ agentHome, dshHome, storeDir: join(dir, 'store') })

  const installed = hub.install(sourcePack, 'agent')
  assert.deepEqual(installed.offered.map(s => s.name), ['first'])
  const linkPath = join(agentHome, 'my-pack')
  assert.equal(lstatSync(linkPath).isSymbolicLink(), true, 'installed pack must be a symlink/junction, not a copy')

  // Upstream additions appear immediately through the link.
  writeSkill(join(sourcePack, 'second'), 'second')
  assert.deepEqual(hub.catalog().offered.map(s => s.name).sort(), ['first', 'second'])

  assert.throws(() => hub.install(sourcePack, 'agent'), /already exists/)

  hub.install(sourcePack, 'dsh')
  assert.equal(lstatSync(join(dshHome, 'my-pack')).isSymbolicLink(), true)
})

test('Off never deletes or relocates disk skills: core modules contain no file-removal APIs or skills.disabled', () => {
  for (const file of ['src/catalog.ts', 'src/hub.ts', 'src/provider.ts', 'src/http.ts', 'src/dsh-skillhub.ts']) {
    const source = read(file)
    assert.doesNotMatch(source, /\b(rmSync|unlinkSync|rmdirSync|unlink|rmdir)\b|skills\.disabled/, file)
  }
})

test('MCP runtime reads only serverName from mcp-client fibers and never reads credentials or stops processes', () => {
  const runtime = read('src/mcp-runtime.ts')
  assert.match(runtime, /fiber\.config\?\.serverName/)
  assert.doesNotMatch(runtime, /fiber\.config\?\.(env|headers|token|secret|auth|command|args|url|apiKey)\b/)
  assert.doesNotMatch(runtime, /fiber\.dispose\s*\(/)
})

test('UI CSS uses host --dsw-* tokens only: no hardcoded hex/hsl palettes, gradients, or custom @font-face', () => {
  for (const file of listFiles('src/client', ['.css'])) {
    const css = read(file)
    assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, `${file} must not hardcode hex colors`)
    assert.doesNotMatch(css, /\bhsla?\s*\(/i, `${file} must not hardcode hsl colors`)
    assert.doesNotMatch(css, /\b(linear|radial|conic)-gradient\s*\(/i, `${file} must not use gradients`)
    assert.doesNotMatch(css, /@font-face\b/i, `${file} must not declare custom fonts`)
    for (const match of css.matchAll(/font-family\s*:\s*([^;]+);/g)) {
      const value = match[1].trim()
      assert.ok(
        value === 'var(--dsw-font-family)' || value.includes('ui-monospace'),
        `${file} unexpected font-family: ${value}`,
      )
    }
  }
})

test('UI has no native <select>, checkbox forest, Install/Delete routes, or removed primitive imports', () => {
  for (const file of listFiles('src/client', ['.ts', '.tsx'])) {
    const source = read(file)
    assert.doesNotMatch(source, /<select\b/i, `${file} must not use native <select>`)
    assert.doesNotMatch(source, /type\s*=\s*['"]checkbox['"]/i, `${file} must not use checkbox inputs`)
    assert.doesNotMatch(source, /['"]\/(delete|install)['"]|\bconfirmPath\b/, `${file} must not expose install/delete UI`)
    assert.doesNotMatch(source, /\b(Glance|Watcher)\b/, `${file} must not reference unrelated products`)
  }

  // Issue #18 guard: useAnchoredPosition was removed from ui-primitives in DSH 0.2.2-rc.3.
  for (const file of listFiles('src/client', ['.ts', '.tsx'])) {
    const source = read(file)
    for (const match of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]@deepseek-ai\/dsh-client-ui-primitives['"]/g)) {
      assert.doesNotMatch(match[1], /\buseAnchoredPosition\b/, `${file} must use local use-anchored-position.ts`)
    }
  }
  const builtClient = read('lib/client.js')
  assert.doesNotMatch(
    builtClient,
    /dsh_client_ui_primitives\.useAnchoredPosition\b/,
    'built lib/client.js must not call removed primitives.useAnchoredPosition',
  )
})

test('UI entrypoints enforce Global-in-Settings and Chat/Project-in-Composer ownership, a11y roles, and reduced-motion', () => {
  const index = read('src/client/index.tsx')
  assert.match(index, /settings\.section[\s\S]*SkillHubSettings/)
  assert.match(index, /function SkillHubSettings[\s\S]*defaultLayer="global"[\s\S]*layers=\{\['global'\]\}[\s\S]*surface="page"/)
  assert.match(index, /conversation\.input\.left[\s\S]*SkillHubChip/)
  assert.match(index, /function SkillHubChip[\s\S]*defaultLayer="session"[\s\S]*layers=\{\['session',\s*'project'\]\}[\s\S]*surface="popover"/)
  assert.match(index, /role="dialog"/)
  assert.match(index, /aria-modal="false"/)
  assert.match(index, /event\.key !== 'Escape'[\s\S]*triggerRef\.current\?\.focus\(\)/)
  assert.match(index, /document\.addEventListener\('pointerdown',\s*closeOutside\)/)

  const panel = read('src/client/SkillHubPanel.tsx')
  assert.match(panel, /role="switch"/)
  assert.match(panel, /aria-checked=\{props\.gate === 'mixed' \? 'mixed' : props\.gate === 'on'\}/)
  assert.match(panel, /role="radiogroup"/)
  assert.match(panel, /role="tablist"/)
  assert.match(panel, /role="tab"/)

  const css = read('src/client/SkillHubPanel.module.css')
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/)
  assert.match(css, /@container\s*\(max-width:\s*460px\)[\s\S]*\.triggerLabel[\s\S]*display:\s*none/)
  assert.match(css, /\.field\s*\{[^}]*box-sizing:\s*border-box\s*;/, '.field must use border-box so 0.2.2-rc.5 Input wrapper does not overflow horizontally')
})

test('row badges only mark Project/Chat overrides and stay hidden for the Global default', () => {
  const panel = read('src/client/SkillHubPanel.tsx')
  const mcp = read('src/client/McpPanel.tsx')
  assert.match(panel, /export function overrideLabel\(t: Copy, layer: LayerName\): string \| undefined \{\s*return layer === 'project' \? t\('override\.project'\) : layer === 'session' \? t\('override\.session'\) : undefined/)
  assert.match(panel, /const override = props\.showSource \? overrideLabel\(t, skill\.source\) : undefined/)
  assert.match(panel, /override !== undefined \? <span className=\{css\.src\} title=\{overrideHint\(t, skill\.source\)\}>\{override\}<\/span> : null/)
  assert.match(mcp, /const override = overrideLabel\(t, server\.source\)/)
  assert.match(mcp, /override !== undefined \? <span className=\{css\.src\} title=\{overrideHint\(t, server\.source\)\}>\{override\}<\/span> : null/)
  assert.doesNotMatch(panel, /\bsourceLabel\(/)
  assert.doesNotMatch(mcp, /\bsourceLabel\(/)
  assert.equal(zh['override.project'], '项目覆盖')
  assert.equal(zh['override.session'], '本对话覆盖')
  assert.equal(en['override.project'], 'Project override')
  assert.equal(en['override.session'], 'Chat override')
  assert.equal(Object.hasOwn(zh, 'layer.projectShort'), false)
  assert.equal(Object.hasOwn(en, 'layer.projectShort'), false)
})

test('locales zh and en share identical keys/placeholders and never call Off Delete or Uninstall', () => {
  const zhKeys = Object.keys(zh).sort()
  const enKeys = Object.keys(en).sort()
  assert.deepEqual(enKeys, zhKeys, 'zh and en locale dictionaries must have identical keys')

  const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort()
  for (const key of zhKeys) {
    assert.ok(zh[key].trim().length > 0, `zh[${key}] must not be empty`)
    assert.ok(en[key].trim().length > 0, `en[${key}] must not be empty`)
    assert.deepEqual(placeholders(en[key]), placeholders(zh[key]), `placeholder mismatch for ${key}`)
  }

  for (const key of ['allOff', 'gate.off', 'refresh.hintOff']) {
    assert.doesNotMatch(en[key], /\b(delete|uninstall|remove)\b/i, `en[${key}] must not imply deletion`)
    assert.doesNotMatch(zh[key], /删除|卸载|移除/, `zh[${key}] must not imply deletion`)
  }
})

test('package identity check passes for committed artifacts', async () => {
  const name = await checkPackage(root)
  assert.equal(name, '@reroll24/dsh-skillhub')
})

test('corrupted Skill and MCP visibility docs fail closed without mutating file bytes or propagation clock', t => {
  const dir = tempDir(t, 'skillhub-corrupt-bytes-')
  const storeDir = join(dir, 'store')
  mkdirSync(storeDir, { recursive: true })
  const raw = '{corrupted json'
  const skillDoc = join(storeDir, 'global.json')
  const mcpDoc = join(storeDir, 'mcp-global.json')
  const clock = join(storeDir, 'propagation-clock.json')
  writeFileSync(skillDoc, raw)
  writeFileSync(mcpDoc, raw)

  const hub = new SkillHub({ agentHome: join(dir, 'agent'), dshHome: join(dir, 'dsh'), storeDir })
  assert.throws(() => hub.toggle({ layer: 'global', target: { kind: 'all', on: false } }), /visibility document/i)
  assert.equal(readFileSync(skillDoc, 'utf8'), raw, 'corrupted global.json must remain byte-for-byte untouched')
  assert.equal(existsSync(clock), false, 'failed SkillHub write must not create or advance propagation clock')

  const mcp = new McpHub({ storeDir })
  assert.throws(() => mcp.toggle({ layer: 'global', server: 'demo', on: false }), /visibility document/i)
  assert.equal(readFileSync(mcpDoc, 'utf8'), raw, 'corrupted mcp-global.json must remain byte-for-byte untouched')
  assert.equal(existsSync(clock), false, 'failed McpHub write must not create or advance propagation clock')
})

test('HTTP handler always terminates with an explicit response and returns 503 when MCP or Host auth is unavailable', async t => {
  const dir = tempDir(t, 'skillhub-http-contract-')
  const hub = new SkillHub({ agentHome: join(dir, 'agent'), dshHome: join(dir, 'dsh'), storeDir: join(dir, 'store') })
  const makeReq = (method, url, body) => {
    const stream = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))])
    stream.method = method
    stream.url = url
    stream.headers = { host: '127.0.0.1' }
    return stream
  }
  const invoke = async (handler, method, url, body) => {
    let ends = 0
    let status = 0
    let payload = ''
    await handler(makeReq(method, url, body), {
      writeHead(code) { status = code },
      end(chunk) { ends += 1; payload = String(chunk) },
    })
    assert.equal(ends, 1, `${method} ${url} must call res.end() exactly once`)
    return { status, body: JSON.parse(payload) }
  }

  const noAuth = handleSkillHubHttp(hub, () => {})
  assert.equal((await invoke(noAuth, 'GET', '/skillhub/catalog')).status, 503)

  const noMcp = handleSkillHubHttp(hub, () => {}, () => undefined)
  assert.equal((await invoke(noMcp, 'GET', '/skillhub/mcp/catalog')).status, 503)
  assert.equal((await invoke(noMcp, 'POST', '/skillhub/mcp/toggle', { layer: 'global', server: 'demo', on: false })).status, 503)
  assert.equal((await invoke(noMcp, 'POST', '/skillhub/mcp/inherit', { layer: 'global', server: 'demo' })).status, 503)
  assert.equal((await invoke(noMcp, 'PUT', '/skillhub/catalog')).status, 405)
  assert.equal((await invoke(noMcp, 'POST', '/skillhub/unknown', {})).status, 404)
})
