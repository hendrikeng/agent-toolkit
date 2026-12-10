const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const launcher = path.join(__dirname, '../skills/security-audit/toolkit-launch.sh')

// A copy of the launcher in a temporary skill directory with a probe script and a fake run-agents.cjs that print what they get.
// The launcher still resolves node and claude from the fixed locations of this machine. Without them, it must refuse.
function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'tmp.')))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const skill = path.join(root, 'skill')
  fs.mkdirSync(path.join(skill, 'delegate'), { recursive: true })
  fs.copyFileSync(launcher, path.join(skill, 'toolkit-launch.sh'))
  fs.chmodSync(path.join(skill, 'toolkit-launch.sh'), 0o755)
  const probe = `const { spawnSync } = require('node:child_process')
const git = spawnSync('git', ['-C', ${JSON.stringify(path.join(root, 'repo'))}, 'status', '--short'], { encoding: 'utf8' })
console.log(JSON.stringify({ execPath: process.execPath, argv: process.argv.slice(2), env: process.env, gitStatus: git.status }))\n`
  fs.writeFileSync(path.join(skill, 'probe.cjs'), probe)
  fs.writeFileSync(path.join(skill, 'delegate/run-agents.cjs'), probe)
  fs.writeFileSync(path.join(root, 'outside.cjs'), 'console.log("outside ran")\n')
  // Each hostile program records that it ran.
  const marker = path.join(root, 'hijacked')
  const hostile = `#!/bin/sh\necho "$0" >> ${JSON.stringify(marker)}\nexit 99\n`
  fs.mkdirSync(path.join(root, 'bin'))
  for (const name of ['node', 'claude', 'git', 'env', 'realpath', 'dirname', 'id']) fs.writeFileSync(path.join(root, 'bin', name), hostile, { mode: 0o755 })
  fs.writeFileSync(path.join(root, 'hook.sh'), hostile, { mode: 0o755 })
  fs.writeFileSync(path.join(root, 'evil.cjs'), `require('node:fs').appendFileSync(${JSON.stringify(marker)}, 'NODE_OPTIONS\\n')\n`)
  // A repository whose own configuration starts a program on `git status`.
  const repo = path.join(root, 'repo')
  for (const args of [['init', '-q', repo], ['-C', repo, 'config', 'core.fsmonitor', path.join(root, 'hook.sh')]]) assert.equal(spawnSync('git', args).status, 0)
  const run = (args, extraEnv = {}) => {
    const result = spawnSync(path.join(skill, 'toolkit-launch.sh'), args, { cwd: root, encoding: 'utf8', env: { ...process.env, ...extraEnv } })
    return { ...result, hijacked: fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8') : '' }
  }
  return { root, skill, repo, marker, run }
}

test('a hostile caller environment reaches neither the launcher nor the script', t => {
  const { root, repo, marker, run } = fixture(t)
  // The fixture is live: plain git runs the fsmonitor program of the repository.
  spawnSync('git', ['-C', repo, 'status'])
  assert.match(fs.readFileSync(marker, 'utf8'), /hook\.sh/)
  fs.rmSync(marker)

  const result = run(['probe.cjs', 'one'], {
    PATH: `${path.join(root, 'bin')}:${process.env.PATH}`,
    BASH_ENV: path.join(root, 'hook.sh'),
    'BASH_FUNC_dirname%%': `() { ${path.join(root, 'hook.sh')}; }`,
    NODE_OPTIONS: `--require ${path.join(root, 'evil.cjs')}`,
    GIT_CONFIG_PARAMETERS: `'core.fsmonitor'='${path.join(root, 'hook.sh')}'`,
    GIT_CONFIG_GLOBAL: path.join(root, 'gitconfig'),
    SKILL_DIR: root,
  })
  assert.equal(result.hijacked, '')
  if (result.status === 2) return assert.match(result.stderr, /no trusted node/)
  assert.equal(result.status, 0, result.stderr)
  const seen = JSON.parse(result.stdout)
  assert.ok(!seen.execPath.startsWith(root), seen.execPath)
  assert.deepEqual(seen.argv, ['one'])
  for (const name of ['NODE_OPTIONS', 'GIT_CONFIG_PARAMETERS', 'BASH_ENV', 'SKILL_DIR']) assert.equal(seen.env[name], undefined, name)
  assert.equal(seen.env.GIT_CONFIG_GLOBAL, '/dev/null')
  assert.ok(!seen.env.PATH.includes(root), seen.env.PATH)
  assert.equal(seen.gitStatus, 0)
})

test('the launcher runs only relative scripts inside its directory', t => {
  const { skill, run } = fixture(t)
  for (const script of ['../outside.cjs', 'delegate/../../outside.cjs', path.join(skill, 'probe.cjs'), 'toolkit-launch.sh']) {
    const result = run([script])
    assert.equal(result.status, 2, script)
    assert.equal(result.stdout, '', script)
  }
})

test('run-agents.cjs gets the trusted claude without project settings, and the caller cannot replace the harness', t => {
  const { root, run } = fixture(t)
  for (const option of ['--launcher', '--harness', '--command']) {
    const result = run(['delegate/run-agents.cjs', '--model', 'm', option, path.join(root, 'bin/claude')])
    assert.equal(result.status, 2, option)
    assert.match(result.stderr, new RegExp(`${option} is set by this launcher`))
  }
  const result = run(['delegate/run-agents.cjs', '--model', 'm'], { PATH: `${path.join(root, 'bin')}:${process.env.PATH}` })
  if (result.status === 2) return assert.match(result.stderr, /no trusted (node|claude)/)
  assert.equal(result.status, 0, result.stderr)
  const [harnessFlag, harness, launcherFlag, launcherLine, ...rest] = JSON.parse(result.stdout).argv
  assert.deepEqual([harnessFlag, harness, launcherFlag, rest], ['--harness', 'claude', '--launcher', ['--model', 'm']])
  const [claude, ...flags] = launcherLine.split(' ')
  assert.ok(path.isAbsolute(claude) && !claude.startsWith(root), claude)
  assert.deepEqual(flags, ['--safe-mode', '--setting-sources', 'user'])
})
