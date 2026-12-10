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
  }
})

// Fake gh and npm stand in for the network. The fake gh prints what the --jq filters return. Paths match by directory, not by string prefix, and one failed entry does not stop the others.
test('the check reports only files under the skill paths, continues after an error, and exits 2', t => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'tmp.')))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.writeFileSync(path.join(root, 'gh'), `#!/usr/bin/env node
const route = process.argv[3]
if (route.startsWith('repos/cloudflare/')) { process.stderr.write('HTTP 404: Not Found\\n'); process.exit(1) }
if (route.includes('/compare/')) console.log(JSON.stringify({ since: '2026-01-01T00:00:00Z', files: ['skills/vue/SKILL.md', 'skills/vue-extra/SKILL.md'] }))
else if (route.includes('skills%2Fvue&')) console.log(JSON.stringify([{ sha: 'a1', message: 'Update vue' }]))
else console.log('[]')
`, { mode: 0o755 })
  const pin = manifest.find(e => e.npm).pin
  fs.writeFileSync(path.join(root, 'npm'), `#!/bin/sh\necho ${pin}\n`, { mode: 0o755 })
  const result = spawnSync(process.execPath, [path.join(__dirname, 'check-upstream.cjs'), '--json'], { env: { ...process.env, PATH: `${root}:${process.env.PATH}` }, encoding: 'utf8' })
  assert.equal(result.status, 2, result.stderr)
  const bySkill = Object.fromEntries(JSON.parse(result.stdout).map(r => [r.skill, r]))
  assert.deepEqual(bySkill.vue.files, ['skills/vue/SKILL.md'])
  assert.deepEqual(bySkill.vue.commits, [{ sha: 'a1', message: 'Update vue' }])
  assert.equal(bySkill['security-audit'].error, 'HTTP 404: Not Found')
  assert.equal(bySkill.caveman.changed, false)
  assert.equal(bySkill['react-doctor'].changed, false)
})
