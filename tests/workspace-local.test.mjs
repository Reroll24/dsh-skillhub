import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { findProjectRoot, skillId } from '../lib/types/catalog.js'
import { Config } from '../lib/types/dsh-skillhub.js'
import { SkillHub } from '../lib/types/hub.js'
import { createSkillHubProvider } from '../lib/types/provider.js'
import { handleSkillHubHttp } from '../lib/types/http.js'

async function skillFile(dir, name, description = `${name} desc`) {
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'SKILL.md'), `---\nname: ${name}\ndescription: ${description}\n---\n\nBody.\n`)
}

function request(path, body, method = 'POST') {
  const payload = body === undefined ? [] : [Buffer.from(JSON.stringify(body))]
  const req = Readable.from(payload)
  req.method = method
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

test('workspace discovery is opt-in and follows the nearest git project root from a nested folder', async () => {
  const root = await mkdtemp(join(tmpdir(), 'skillhub-workspace-'))
  const agent = join(root, 'agent')
  const dsh = join(root, 'dsh')
  const repo = join(root, 'repo')
  const nested = join(repo, 'packages', 'app')
  await mkdir(join(repo, '.git'), { recursive: true })
  await mkdir(nested, { recursive: true })
  await skillFile(join(agent, 'global-agent'), 'global-agent')
  await mkdir(dsh, { recursive: true })
  await skillFile(join(repo, '.dsh', 'skills', 'repo-dsh'), 'repo-dsh')
  await skillFile(join(repo, '.agents', 'skills', 'repo-agents'), 'repo-agents')
  await skillFile(join(nested, '.dsh', 'skills', 'nested-only'), 'nested-only')

  const off = new SkillHub({ agentHome: agent, dshHome: dsh, storeDir: join(root, 'store-off') })
  const before = off.catalog({ layer: 'project', folder: nested, resolved: true })
  assert.deepEqual(before.inventory.map(skill => skill.name).sort(), ['global-agent'])
  assert.equal(before.workspaceSkills, false)

  const on = new SkillHub({
    agentHome: agent,
    dshHome: dsh,
    storeDir: join(root, 'store-on'),
    includeWorkspaceSkills: true,
  })
  const catalog = on.catalog({ layer: 'project', folder: nested, resolved: true })
  assert.equal(catalog.workspaceSkills, true)
  assert.equal(resolve(catalog.workspaceRoot).toLowerCase(), resolve(repo).toLowerCase())
  assert.deepEqual(catalog.inventory.map(skill => skill.name).sort(), ['global-agent', 'repo-agents', 'repo-dsh'])
  assert.deepEqual(
    catalog.tree.filter(home => home.home.startsWith('project-')).map(home => home.home).sort(),
    ['project-agents', 'project-dsh'],
  )
  const projectDsh = catalog.inventory.find(skill => skill.name === 'repo-dsh')
  const projectAgents = catalog.inventory.find(skill => skill.name === 'repo-agents')
  assert.equal(projectDsh.id, skillId('project-dsh', 'repo-dsh/SKILL.md', repo))
  assert.equal(projectDsh.home, 'project-dsh')
  assert.equal(projectAgents.id, skillId('project-agents', 'repo-agents/SKILL.md', repo))
  assert.equal(projectAgents.home, 'project-agents')

  // Workspace roots are workspace-bound: without a folder/cwd they are not scanned.
  const globalOnly = on.catalog({ layer: 'global' })
  assert.deepEqual(globalOnly.inventory.map(skill => skill.name), ['global-agent'])
  assert.equal(globalOnly.workspaceRoot, undefined)

  // Nearest .git wins over an outer repository; no marker falls back to cwd.
  const inner = join(repo, 'packages', 'inner')
  await mkdir(join(inner, '.git'), { recursive: true })
  assert.equal(resolve(findProjectRoot(join(inner, 'src'))).toLowerCase(), resolve(inner).toLowerCase())
  const plain = join(root, 'plain')
  await mkdir(plain, { recursive: true })
  assert.equal(resolve(findProjectRoot(plain)).toLowerCase(), resolve(plain).toLowerCase())
})

test('includeWorkspaceSkills is a live volatile config field', () => {
  const field = Config.dict.includeWorkspaceSkills
  assert.equal(field.meta.volatile, true)
  const projected = Config.toJSON()
  const root = projected.refs[String(projected.uid)]
  const fieldId = root.dict.includeWorkspaceSkills
  const serialized = projected.refs[String(fieldId)]
  assert.equal(serialized.meta.volatile, true)
  assert.equal(serialized.meta.default, false)
})

test('project-skill tag debug settings are live volatile config fields', () => {
  const projected = Config.toJSON()
  const root = projected.refs[String(projected.uid)]
  for (const [name, fallback] of [['showProjectSkillTag', true], ['projectSkillTagText', '']]) {
    const field = Config.dict[name]
    assert.equal(field.meta.volatile, true)
    const serialized = projected.refs[String(root.dict[name])]
    assert.equal(serialized.meta.volatile, true)
    assert.equal(serialized.meta.default, fallback)
  }
})

test('workspace discovery reads a live includeWorkspaceSkills source on every catalog call', async () => {
  const root = await mkdtemp(join(tmpdir(), 'skillhub-workspace-live-'))
  const agent = join(root, 'agent')
  const dsh = join(root, 'dsh')
  const repo = join(root, 'repo')
  await mkdir(join(repo, '.git'), { recursive: true })
  await skillFile(join(agent, 'global-agent'), 'global-agent')
  await mkdir(dsh, { recursive: true })
  await skillFile(join(repo, '.dsh', 'skills', 'local-skill'), 'local-skill')

  let live = false
  const hub = new SkillHub({
    agentHome: agent,
    dshHome: dsh,
    storeDir: join(root, 'store'),
    includeWorkspaceSkills: () => live,
  })
  const read = () => hub.catalog({ layer: 'project', folder: repo, resolved: true })

  let catalog = read()
  assert.equal(hub.includeWorkspaceSkills, false)
  assert.equal(catalog.workspaceSkills, false)
  assert.deepEqual(catalog.inventory.map(skill => skill.name), ['global-agent'])

  live = true
  catalog = read()
  assert.equal(hub.includeWorkspaceSkills, true)
  assert.equal(catalog.workspaceSkills, true)
  assert.deepEqual(catalog.inventory.map(skill => skill.name).sort(), ['global-agent', 'local-skill'])

  live = false
  catalog = read()
  assert.equal(catalog.workspaceSkills, false)
  assert.deepEqual(catalog.inventory.map(skill => skill.name), ['global-agent'])
})

test('same-name project and user copies toggle independently with fallback by source priority', async () => {
  const root = await mkdtemp(join(tmpdir(), 'skillhub-workspace-provider-'))
  const agent = join(root, 'agent')
  const dsh = join(root, 'dsh')
  const repo = join(root, 'repo')
  await mkdir(join(repo, '.git'), { recursive: true })
  await mkdir(agent, { recursive: true })
  await skillFile(join(dsh, 'shared'), 'shared', 'user copy')
  await skillFile(join(repo, '.dsh', 'skills', 'shared'), 'shared', 'project copy')
  await skillFile(join(repo, '.agents', 'skills', 'shared-agents'), 'shared-agents', 'agents copy')

  const hub = new SkillHub({
    agentHome: agent,
    dshHome: dsh,
    storeDir: join(root, 'store'),
    includeWorkspaceSkills: true,
  })
  const provider = createSkillHubProvider(hub)
  let listed = await provider.list({ cwd: repo })
  const shared = listed.find(skill => skill.name === 'shared')
  const agents = listed.find(skill => skill.name === 'shared-agents')
  assert.equal(shared.description, 'project copy')
  assert.equal(shared.source, 'project-dsh')
  assert.equal(shared.rank, 50)
  assert.equal(shared.invocation.modelInvocable, true)
  assert.equal(agents.source, 'project-agents')
  assert.equal(agents.rank, 150)

  const projectId = skillId('project-dsh', 'shared/SKILL.md', repo)
  const userId = skillId('dsh', 'shared/SKILL.md')

  // Turning the lower-priority user copy off does not affect the enabled project copy.
  hub.toggle({ layer: 'project', folder: repo, target: { kind: 'skill', id: userId, on: false } })
  listed = await provider.list({ cwd: repo })
  assert.equal(listed.find(skill => skill.name === 'shared').description, 'project copy')

  // Re-enable the user copy, then turn the project copy off: the user copy
  // becomes visible again, and still outranks the official project candidate.
  hub.toggle({ layer: 'project', folder: repo, target: { kind: 'skill', id: userId, on: true } })
  hub.toggle({ layer: 'project', folder: repo, target: { kind: 'skill', id: projectId, on: false } })
  listed = await provider.list({ cwd: repo })
  const userFallback = listed.find(skill => skill.name === 'shared')
  assert.equal(userFallback.description, 'user copy')
  assert.equal(userFallback.source, 'user-dsh')
  assert.equal(userFallback.rank, 50)
  assert.equal(userFallback.invocation.modelInvocable, true)

  // With every copy off, a disabled high-priority candidate still blocks the
  // official filesystem provider from refilling the disabled name.
  hub.toggle({ layer: 'project', folder: repo, target: { kind: 'skill', id: userId, on: false } })
  listed = await provider.list({ cwd: repo })
  const disabled = listed.find(skill => skill.name === 'shared')
  assert.equal(disabled.description, 'project copy')
  assert.equal(disabled.source, 'project-dsh')
  assert.equal(disabled.rank, 50)
  assert.deepEqual(disabled.invocation, { modelInvocable: false, userInvocable: false })
})

test('a lower-priority enabled project copy wins the name over a disabled higher-priority one', async () => {
  const root = await mkdtemp(join(tmpdir(), 'skillhub-workspace-project-fallback-'))
  const agent = join(root, 'agent')
  const dsh = join(root, 'dsh')
  const repo = join(root, 'repo')
  await mkdir(join(repo, '.git'), { recursive: true })
  await mkdir(agent, { recursive: true })
  await mkdir(dsh, { recursive: true })
  await skillFile(join(repo, '.dsh', 'skills', 'shared-dsh'), 'shared', 'project-dsh copy')
  await skillFile(join(repo, '.agents', 'skills', 'shared-agents'), 'shared', 'project-agents copy')
  const hub = new SkillHub({
    agentHome: agent,
    dshHome: dsh,
    storeDir: join(root, 'store'),
    includeWorkspaceSkills: true,
  })
  const provider = createSkillHubProvider(hub)
  hub.toggle({
    layer: 'project',
    folder: repo,
    target: { kind: 'skill', id: skillId('project-dsh', 'shared-dsh/SKILL.md', repo), on: false },
  })
  const listed = await provider.list({ cwd: repo })
  const selected = listed.find(skill => skill.name === 'shared')
  assert.equal(selected.description, 'project-agents copy')
  assert.equal(selected.source, 'project-agents')
  // Must still outrank the official project-dsh candidate at rank 100.
  assert.equal(selected.rank, 50)
  assert.equal(selected.invocation.modelInvocable, true)
})

test('project-local gates are isolated per workspace and never modify workspace skill files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'skillhub-workspace-gates-'))
  const agent = join(root, 'agent')
  const dsh = join(root, 'dsh')
  await mkdir(agent, { recursive: true })
  await mkdir(dsh, { recursive: true })
  await skillFile(join(agent, 'user-skill'), 'user-skill')
  const repos = []
  for (const name of ['repo-a', 'repo-b']) {
    const repo = join(root, name)
    await mkdir(join(repo, '.git'), { recursive: true })
    await skillFile(join(repo, '.dsh', 'skills', 'local-only'), 'local-only', name)
    repos.push(repo)
  }
  const [repoA, repoB] = repos
  const hub = new SkillHub({
    agentHome: agent,
    dshHome: dsh,
    storeDir: join(root, 'store'),
    includeWorkspaceSkills: true,
  })
  const idA = skillId('project-dsh', 'local-only/SKILL.md', repoA)
  const idB = skillId('project-dsh', 'local-only/SKILL.md', repoB)
  assert.notEqual(idA, idB)
  const sourcePath = join(repoA, '.dsh', 'skills', 'local-only', 'SKILL.md')
  const before = await readFile(sourcePath, 'utf8')

  hub.toggle({ layer: 'project', folder: repoA, target: { kind: 'skill', id: idA, on: false } })
  const a = hub.catalog({ layer: 'project', folder: repoA, resolved: true })
  const b = hub.catalog({ layer: 'project', folder: repoB, resolved: true })
  assert.equal(a.inventory.find(skill => skill.name === 'local-only').gate, 'off')
  assert.equal(b.inventory.find(skill => skill.name === 'local-only').gate, 'on')
  assert.equal(await readFile(sourcePath, 'utf8'), before)
  assert.deepEqual(a.offered.map(skill => skill.name), ['user-skill'])
  assert.deepEqual(b.offered.map(skill => skill.name).sort(), ['local-only', 'user-skill'])
})

test('HTTP catalog exposes workspace metadata and accepts project-home toggles', async () => {
  const root = await mkdtemp(join(tmpdir(), 'skillhub-workspace-http-'))
  const agent = join(root, 'agent')
  const dsh = join(root, 'dsh')
  const repo = join(root, 'repo')
  await mkdir(agent, { recursive: true })
  await mkdir(dsh, { recursive: true })
  await mkdir(join(repo, '.git'), { recursive: true })
  await skillFile(join(repo, '.dsh', 'skills', 'local-only'), 'local-only')
  const hub = new SkillHub({
    agentHome: agent,
    dshHome: dsh,
    storeDir: join(root, 'store'),
    includeWorkspaceSkills: true,
  })
  const handle = handleSkillHubHttp(hub, () => {}, () => undefined)
  const url = `/skillhub/catalog?folder=${encodeURIComponent(repo)}&layer=project`

  const fetched = response()
  await handle(request(url, undefined, 'GET'), fetched)
  assert.equal(fetched.result.status, 200)
  const payload = JSON.parse(fetched.result.body)
  assert.equal(payload.workspaceSkills, true)
  assert.equal(resolve(payload.workspaceRoot).toLowerCase(), resolve(repo).toLowerCase())
  assert.deepEqual(payload.offered.map(skill => skill.name), ['local-only'])
  assert.ok(payload.tree.some(home => home.home === 'project-dsh'))

  const toggled = response()
  await handle(request('/skillhub/toggle', {
    layer: 'project',
    folder: repo,
    kind: 'home',
    home: 'project-dsh',
    on: false,
  }), toggled)
  assert.equal(toggled.result.status, 200)
  assert.deepEqual(JSON.parse(toggled.result.body).offered, [])
})

test('project-skill tag settings are read live into the catalog payload', async () => {
  const root = await mkdtemp(join(tmpdir(), 'skillhub-project-tag-'))
  const agent = join(root, 'agent')
  const dsh = join(root, 'dsh')
  const repo = join(root, 'repo')
  await mkdir(agent, { recursive: true })
  await mkdir(dsh, { recursive: true })
  await mkdir(join(repo, '.git'), { recursive: true })
  let show = true
  let text = ''
  const hub = new SkillHub({
    agentHome: agent,
    dshHome: dsh,
    storeDir: join(root, 'store'),
    showProjectSkillTag: () => show,
    projectSkillTagText: () => text,
  })
  const handle = handleSkillHubHttp(hub, () => {}, () => undefined)
  const url = `/skillhub/catalog?folder=${encodeURIComponent(repo)}&layer=project`
  const read = async () => {
    const payload = response()
    await handle(request(url, undefined, 'GET'), payload)
    assert.equal(payload.result.status, 200)
    return JSON.parse(payload.result.body)
  }

  let payload = await read()
  assert.equal(payload.showProjectSkillTag, true)
  assert.equal(payload.projectSkillTagText, '')
  show = false
  text = '本地技能'
  payload = await read()
  assert.equal(payload.showProjectSkillTag, false)
  assert.equal(payload.projectSkillTagText, '本地技能')

  const defaults = new SkillHub({ agentHome: agent, dshHome: dsh, storeDir: join(root, 'store-default') })
  assert.equal(defaults.showProjectSkillTag, true)
  assert.equal(defaults.projectSkillTagText, '')
})

test('HTTP config endpoint reads and saves workspace and project-tag debug settings through the Host writer', async () => {
  const root = await mkdtemp(join(tmpdir(), 'skillhub-workspace-config-'))
  const agent = join(root, 'agent')
  const dsh = join(root, 'dsh')
  const repo = join(root, 'repo')
  await mkdir(agent, { recursive: true })
  await mkdir(dsh, { recursive: true })
  await mkdir(join(repo, '.git'), { recursive: true })
  await skillFile(join(repo, '.dsh', 'skills', 'local-only'), 'local-only')
  let include = false
  let show = true
  let text = ''
  const writes = []
  let invalidated = 0
  const hub = new SkillHub({
    agentHome: agent,
    dshHome: dsh,
    storeDir: join(root, 'store'),
    includeWorkspaceSkills: () => include,
    showProjectSkillTag: () => show,
    projectSkillTagText: () => text,
  })
  const handle = handleSkillHubHttp(hub, () => { invalidated += 1 }, () => undefined, undefined, async patch => {
    writes.push(patch)
    if (patch.includeWorkspaceSkills !== undefined) include = patch.includeWorkspaceSkills
    if (patch.showProjectSkillTag !== undefined) show = patch.showProjectSkillTag
    if (patch.projectSkillTagText !== undefined) text = patch.projectSkillTagText
  })
  const catalogUrl = `/skillhub/catalog?folder=${encodeURIComponent(repo)}&layer=project`
  const before = response()
  await handle(request(catalogUrl, undefined, 'GET'), before)
  const beforeBody = JSON.parse(before.result.body)
  assert.equal(beforeBody.workspaceSkills, false)
  assert.equal(beforeBody.showProjectSkillTag, true)
  assert.equal(beforeBody.projectSkillTagText, '')

  const updated = response()
  await handle(request('/skillhub/config', { includeWorkspaceSkills: true }), updated)
  assert.equal(updated.result.status, 200)
  assert.deepEqual(JSON.parse(updated.result.body), {
    includeWorkspaceSkills: true,
    showProjectSkillTag: true,
    projectSkillTagText: '',
  })
  assert.deepEqual(writes, [{ includeWorkspaceSkills: true }])
  assert.equal(invalidated, 1)

  const hidden = response()
  await handle(request('/skillhub/config', { showProjectSkillTag: false }), hidden)
  assert.equal(hidden.result.status, 200)
  assert.deepEqual(JSON.parse(hidden.result.body), {
    includeWorkspaceSkills: true,
    showProjectSkillTag: false,
    projectSkillTagText: '',
  })
  assert.deepEqual(writes[1], { showProjectSkillTag: false })
  assert.equal(invalidated, 1)

  const renamed = response()
  await handle(request('/skillhub/config', { projectSkillTagText: '本地技能' }), renamed)
  assert.equal(renamed.result.status, 200)
  assert.deepEqual(JSON.parse(renamed.result.body), {
    includeWorkspaceSkills: true,
    showProjectSkillTag: false,
    projectSkillTagText: '本地技能',
  })
  assert.deepEqual(writes[2], { projectSkillTagText: '本地技能' })

  const combined = response()
  await handle(request('/skillhub/config', { showProjectSkillTag: true, projectSkillTagText: '项目技能' }), combined)
  assert.equal(combined.result.status, 200)
  assert.deepEqual(JSON.parse(combined.result.body), {
    includeWorkspaceSkills: true,
    showProjectSkillTag: true,
    projectSkillTagText: '项目技能',
  })
  assert.deepEqual(writes[3], { showProjectSkillTag: true, projectSkillTagText: '项目技能' })
  assert.equal(invalidated, 1)

  const after = response()
  await handle(request(catalogUrl, undefined, 'GET'), after)
  const afterBody = JSON.parse(after.result.body)
  assert.equal(afterBody.workspaceSkills, true)
  assert.equal(afterBody.showProjectSkillTag, true)
  assert.equal(afterBody.projectSkillTagText, '项目技能')
  assert.ok(afterBody.tree.some(home => home.home === 'project-dsh'))

  for (const body of [
    { includeWorkspaceSkills: 'yes' },
    { showProjectSkillTag: 1 },
    { projectSkillTagText: false },
    {},
    { unknown: true },
  ]) {
    const invalid = response()
    await handle(request('/skillhub/config', body), invalid)
    assert.equal(invalid.result.status, 400, JSON.stringify(body))
  }
  assert.equal(writes.length, 4)

  const unavailable = response()
  const noWriter = handleSkillHubHttp(hub, () => {}, () => undefined)
  await noWriter(request('/skillhub/config', { includeWorkspaceSkills: false }), unavailable)
  assert.equal(unavailable.result.status, 503)
})

test('settings panel exposes workspace-local and project-tag debug settings wired to the config API', () => {
  const panel = readFileSync(new URL('../src/client/SkillHubPanel.tsx', import.meta.url), 'utf8')
  const api = readFileSync(new URL('../src/client/catalog-api.ts', import.meta.url), 'utf8')
  const locales = readFileSync(new URL('../src/client/locales.ts', import.meta.url), 'utf8')
  assert.match(panel, /data-ud-check="skillhub-workspace-setting"/)
  assert.match(panel, /data-ud-check="skillhub-project-tag-setting"/)
  assert.match(panel, /data-ud-check="skillhub-project-tag-text-setting"/)
  assert.match(panel, /saveConfig\('includeWorkspaceSkills', \{ includeWorkspaceSkills: on \}\)/)
  assert.match(panel, /saveConfig\('showProjectSkillTag', \{ showProjectSkillTag: on \}\)/)
  assert.match(panel, /saveConfig\('projectSkillTagText', \{ projectSkillTagText: next \}\)/)
  assert.match(panel, /postConfig\(patch\)/)
  assert.match(panel, /<Input id="skillhub-project-tag-text"/)
  assert.match(panel, /onBlur=\{saveTagText\}/)
  assert.match(panel, /event\.currentTarget\.blur\(\)/)
  assert.match(panel, /props\.projectTag !== undefined/)
  assert.match(panel, /catalog\?\.showProjectSkillTag === false/)
  assert.match(panel, /catalog\?\.projectSkillTagText \?\? ''/)
  assert.match(panel, /IconSettingsOutlineRegular/)
  assert.match(panel, /setTab\('settings'\)/)
  assert.match(api, /export async function postConfig/)
  assert.match(api, /showProjectSkillTag\?: boolean/)
  assert.match(api, /projectSkillTagText\?: string/)
  assert.match(locales, /'workspace\.settings\.title'/)
  assert.match(locales, /'projectTag\.toggle\.title'/)
  assert.match(locales, /'projectTag\.text\.title'/)
  assert.match(locales, /'switch\.projectTag'/)
  assert.match(locales, /'error\.save'/)
})
