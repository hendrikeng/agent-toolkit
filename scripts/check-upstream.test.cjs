const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const repo = path.join(__dirname, '..')
const manifest = require('./upstream.json')

test('the upstream manifest and the NOTICE pins stay in step', () => {
  const skills = path.join(repo, 'skills')
  const names = manifest.map(e => e.skill)
  assert.equal(new Set(names).size, names.length, 'one entry per skill')
  for (const entry of manifest) {
    const dir = path.join(skills, entry.skill)
    assert.ok(fs.statSync(dir).isDirectory(), `${entry.skill} is a skill directory`)
    // react-doctor has no NOTICE.md; its pin is in the wrapper that runs it.
    const source = entry.npm ? path.join(dir, 'scripts/react-doctor') : path.join(dir, 'NOTICE.md')
    assert.ok(fs.readFileSync(source, 'utf8').includes(entry.npm ? `${entry.npm}@${entry.pin}` : entry.pin), `${entry.skill} pin ${entry.pin} is in ${path.relative(repo, source)}`)
  }
  for (const name of fs.readdirSync(skills)) {
    const notice = path.join(skills, name, 'NOTICE.md')
    if (fs.existsSync(notice) && /github\.com\/|Source: /.test(fs.readFileSync(notice, 'utf8'))) assert.ok(names.includes(name), `${name} has an upstream entry`)
    // An upstream update replaces SKILL.md and can drop the pointer to a Toolkit file.
    for (const file of ['toolkit-additions.md', 'toolkit-launch.sh']) {
      if (fs.existsSync(path.join(skills, name, file))) assert.ok(fs.readFileSync(path.join(skills, name, 'SKILL.md'), 'utf8').includes(file), `${name}/SKILL.md points to ${file}`)
    }
  }
})

// Fake gh and npm stand in for the network. The fake gh prints what the --jq filters return.
// Each manifest path has the tree SHA "old" at the pin. At HEAD, the paths of the repositories in FAKE_CHANGED have "new". FAKE_FAIL fails one repository.
test('the check compares path SHAs, ignores deferred entries in the exit code, and continues after an error', t => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'tmp.')))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  // A copy of the check reads a manifest with one synthetic deferred entry, so the test does not depend on which real entries are deferred.
  const fixture = [...manifest, { skill: 'deferred-fixture', repo: 'example/deferred', paths: ['skills/deferred'], pin: 'p1', deferred: 'Review by 2027-01-01.' }]
  fs.writeFileSync(path.join(root, 'upstream.json'), JSON.stringify(fixture))
  fs.copyFileSync(path.join(__dirname, 'check-upstream.cjs'), path.join(root, 'check-upstream.cjs'))
  fs.writeFileSync(path.join(root, 'gh'), `#!/usr/bin/env node
const manifest = require(${JSON.stringify(path.join(root, 'upstream.json'))})
const route = process.argv[3]
const repo = route.split('/').slice(1, 3).join('/')
const out = x => console.log(JSON.stringify(x))
if (repo === process.env.FAKE_FAIL) { process.stderr.write('HTTP 404: Not Found\\n'); process.exit(1) }
const tree = route.match(/git\\/trees\\/([^:]+):(.*)$/)
const ref = route.match(/commits\\/([^?]+)$/)
if (tree) {
  const sha = tree[1] === 'head' && process.env.FAKE_CHANGED.split(',').includes(repo) ? 'new' : 'old'
  const paths = manifest.filter(e => e.repo === repo).flatMap(e => e.paths)
  out(paths.filter(p => p.slice(0, Math.max(p.lastIndexOf('/'), 0)) === tree[2]).map(p => ({ path: p.slice(p.lastIndexOf('/') + 1), sha })))
} else if (ref) out({ sha: ref[1] === 'HEAD' ? 'head' : ref[1], date: '2026-01-01T00:00:00Z' })
else if (route.includes('skills%2Fvue-best-practices&')) out([{ sha: 'a1', message: 'Update vue' }])
else out([])
`, { mode: 0o755 })
  const pin = manifest.find(e => e.npm).pin
  fs.writeFileSync(path.join(root, 'npm'), `#!/bin/sh\necho ${pin}\n`, { mode: 0o755 })
  const runCheck = (args, changed, fail) => spawnSync(process.execPath, [path.join(root, 'check-upstream.cjs'), ...args], { env: { ...process.env, PATH: `${root}:${process.env.PATH}`, FAKE_CHANGED: changed, FAKE_FAIL: fail }, encoding: 'utf8' })
  const check = (changed, fail = '') => {
    const result = runCheck(['--json'], changed, fail)
    return { status: result.status, stderr: result.stderr, bySkill: Object.fromEntries(JSON.parse(result.stdout).map(r => [r.skill, r])) }
  }

  const deferredOnly = check('example/deferred')
  assert.equal(deferredOnly.status, 0, deferredOnly.stderr)
  assert.equal(deferredOnly.bySkill['deferred-fixture'].changed, true)
  assert.equal(deferredOnly.bySkill['deferred-fixture'].deferred, 'Review by 2027-01-01.')
  // The table names the reason of each deferred entry below the rows.
  const table = runCheck([], 'example/deferred', '')
  assert.equal(table.status, 0, table.stderr)
  assert.match(table.stdout, /^Deferred deferred-fixture: Review by 2027-01-01\.$/m)

  const vueChanged = check('vuejs-ai/skills,example/deferred')
  assert.equal(vueChanged.status, 1, vueChanged.stderr)
  assert.deepEqual(vueChanged.bySkill.vue.changedPaths, ['skills/vue-best-practices'])
  assert.deepEqual(vueChanged.bySkill.vue.commits, [{ sha: 'a1', message: 'Update vue' }])
  assert.equal(vueChanged.bySkill.caveman.changed, false)
  assert.equal(vueChanged.bySkill['react-doctor'].changed, false)

  const failed = check('vuejs-ai/skills', 'fastapi/fastapi')
  assert.equal(failed.status, 2, failed.stderr)
  assert.equal(failed.bySkill.fastapi.error, 'HTTP 404: Not Found')
  assert.deepEqual(failed.bySkill.vue.changedPaths, ['skills/vue-best-practices'])
})
