import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import semver from 'semver'

const satisfies = (version, range) => semver.satisfies(version, range, { includePrerelease: false })
const satisfiesHost = (version, range) => semver.satisfies(version, range, { includePrerelease: true })
const DSH_RANGE = '>=0.2.2-rc.1 <0.2.3-0 || >=0.3.0-rc.1 <0.3.1-0 || >=0.4.0-rc.1 <0.4.1-0'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (name) => readFileSync(join(root, name), 'utf8')

test('declares dsh.bundle.patch so add joins the profile layer stack', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.match(read('cordis.patch.yml'), /name:\s*'@aa2246740\/dsh-skillhub'/)
  assert.doesNotMatch(read('cordis.patch.yml'), /name:\s*['"]?\.\//)
})

test('points the Host at committed JS, not TypeScript source', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.main, 'lib/dsh-skillhub.js')
  assert.equal(pkg.exports['.'].default, './lib/dsh-skillhub.js')
  assert.equal(pkg.exports['./client'].default, './lib/client.js')
  assert.equal(pkg.dsh.client.entry, './lib/client.js')
  assert.equal(pkg.scripts.prepare, undefined)
  assert.ok(pkg.files.includes('lib/*.js') || pkg.files.includes('lib/dsh-skillhub.js'))
  assert.ok(pkg.files.includes('cordis.patch.yml'))
})

test('ships a loadable Host entry with named apply / name / inject', () => {
  const host = read('lib/dsh-skillhub.js')
  assert.match(host, /\bexport\b[\s\S]*\bapply\b/)
  assert.match(host, /\bexport\b[\s\S]*\bname\b/)
  assert.match(host, /\bexport\b[\s\S]*\binject\b/)
  assert.match(host, /\[my-plugins\/dsh-skillhub\] loaded/)
  assert.doesNotMatch(host, /from ['"]\.\/.*\.ts['"]/)
})

test('ships the prebuilt web client without machine paths', () => {
  const client = read('lib/client.js')
  assert.match(client, /dsh-skillhub/)
  assert.match(client, /__ModuleLoader__/)
  assert.doesNotMatch(client, /(?:^|[\s"'`=(])(?:\/(?:Users|home|opt|var|tmp|private|agent)\/|[A-Za-z]:\\)/)
})

test('peer range accepts Harness 0.2.2, 0.3.0-rc.1 and 0.4.0-rc.1 and rejects neighboring lines', () => {
  const pkg = JSON.parse(read('package.json'))
  const peers = Object.entries(pkg.peerDependencies).filter(([name]) => name.startsWith('@deepseek-ai/dsh-'))
  assert.ok(peers.length >= 11)
  assert.equal(pkg.engines.dsh, DSH_RANGE)
  for (const [name, range] of peers) {
    assert.equal(range, DSH_RANGE, name)
    assert.equal(pkg.devDependencies[name], '0.4.0-rc.2', name)
    for (const check of [satisfies, satisfiesHost]) {
      assert.equal(check('0.2.2-rc.1', range), true, name)
      assert.equal(check('0.2.2-rc.5', range), true, name)
      assert.equal(check('0.2.2', range), true, name)
      assert.equal(check('0.3.0-rc.1', range), true, name)
      assert.equal(check('0.3.0', range), true, name)
      assert.equal(check('0.4.0-rc.1', range), true, name)
      assert.equal(check('0.4.0-rc.2', range), true, name)
      assert.equal(check('0.4.0', range), true, name)
      assert.equal(check('0.2.1', range), false, name)
      assert.equal(check('0.2.1-rc.5', range), false, name)
      assert.equal(check('0.2.2-alpha.1', range), false, name)
      assert.equal(check('0.2.0-rc.2', range), false, name)
      assert.equal(check('0.2.3-alpha.1', range), false, name)
      assert.equal(check('0.3.0-alpha.1', range), false, name)
      assert.equal(check('0.3.1-0', range), false, name)
      assert.equal(check('0.3.1-alpha.1', range), false, name)
      assert.equal(check('0.4.0-alpha.1', range), false, name)
      assert.equal(check('0.4.1-0', range), false, name)
      assert.equal(check('0.4.1-alpha.1', range), false, name)
    }
  }
  assert.equal(pkg.peerDependencies['@deepseek-ai/cordis'], '^4.1.0 || ~4.2.0 || ~4.3.0')
  assert.equal(pkg.devDependencies['@deepseek-ai/cordis'], '4.3.0')
  assert.equal(satisfies('4.2.0', pkg.peerDependencies['@deepseek-ai/cordis']), true)
  assert.equal(satisfies('4.3.0', pkg.peerDependencies['@deepseek-ai/cordis']), true)
  assert.equal(pkg.peerDependencies['@deepseek-ai/schemastery'], '^3.19.0 || ~3.20.0 || ~3.21.0')
  assert.equal(pkg.devDependencies['@deepseek-ai/schemastery'], '3.21.0')
  assert.equal(satisfies('3.20.0', pkg.peerDependencies['@deepseek-ai/schemastery']), true)
  assert.equal(satisfies('3.21.0', pkg.peerDependencies['@deepseek-ai/schemastery']), true)
  assert.equal(JSON.stringify(pkg).includes('0.1.5-rc'), false)
  assert.equal(JSON.stringify(pkg).includes('0.1.7-rc'), false)
  assert.equal(JSON.stringify(pkg).includes('0.2.0-alpha'), false)
  assert.equal(pkg.version, '1.0.12')
})

test('documents the official web install one-liner', () => {
  const readme = read('README.md')
  const lead = readme.slice(0, 600)
  assert.match(readme, /dsh plugin --profile web add @aa2246740\/dsh-skillhub@1\.0\.12/)
  assert.match(readme, /github:aa2246740\/dsh-skillhub#v1\.0\.12/)
  assert.doesNotMatch(readme, /@aa2246740\/dsh-skillhub@1\.0\.11|dsh-skillhub#v1\.0\.11/)
  assert.doesNotMatch(readme, /@aa2246740\/dsh-skillhub@1\.0\.10|dsh-skillhub#v1\.0\.10/)
  assert.doesNotMatch(readme, /@aa2246740\/dsh-skillhub@1\.0\.9|dsh-skillhub#v1\.0\.9/)
  assert.match(lead, /无需 pnpm、本地构建或 DSHX/)
  assert.doesNotMatch(readme, /dshx plugin|my-plugins|activate-new-client/)
})

test('pnpm pack stages the stock bundle files', () => {
  const packed = process.platform === 'win32'
    ? spawnSync('pnpm.cmd pack --dry-run', { cwd: root, encoding: 'utf8', shell: true })
    : spawnSync('pnpm', ['pack', '--dry-run'], { cwd: root, encoding: 'utf8' })
  assert.equal(packed.status, 0, packed.stderr || packed.stdout)
  const listing = `${packed.stdout}\n${packed.stderr}`
  assert.match(listing, /lib\/dsh-skillhub\.js/)
  assert.match(listing, /lib\/client\.js/)
  assert.match(listing, /cordis\.patch\.yml/)
})
