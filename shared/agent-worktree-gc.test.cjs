const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const helper = path.join(__dirname, 'agent-worktree-gc.cjs')

// Real Git repositories and worktrees. gh, lsof, and paseo are fakes that print fixture files, so the test runs offline.
// A copy of the helper gets the fixture home, a PATH with only the fakes and git, and a fixture temporary root.
function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agent-worktree-gc-test-')))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const at = (...parts) => path.join(root, ...parts)
  const write = (file, content, mode) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content, { mode }) }
  const old = { GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' }
  const git = (cwd, args, env = old) => {
    const result = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'core.hooksPath=/dev/null', '-C', cwd, ...args], { encoding: 'utf8', env: { ...process.env, ...env } })
    assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`)
    return result.stdout.trim()
  }
  const bin = at('bin')
  write(path.join(bin, 'gh'), `#!/bin/sh\n[ -f ${at('gh')}/"$4".json ] && exec /bin/cat ${at('gh')}/"$4".json\necho '[]'\n`, 0o755)
  write(path.join(bin, 'lsof'), `#!/bin/sh\nexec /bin/cat ${at('lsof.txt')}\n`, 0o755)
  write(path.join(bin, 'paseo'), `#!/bin/sh\ncase "$1 $2" in\n'workspace ls') exec /bin/cat ${at('workspaces.json')} ;;\n'ls -g') exec /bin/cat ${at('agents.json')} ;;\n'workspace archive') echo "$3" >> ${at('archived.log')}; echo '{}' ;;\n*) exit 9 ;;\nesac\n`, 0o755)
  fs.symlinkSync(spawnSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim(), path.join(bin, 'git'))
  write(at('home/.config/agent-toolkit/local.env'), `TOOLKIT_PROJECT_ROOTS="${at('code')}"\n`)
  write(at('home/.paseo/config.json'), JSON.stringify({ worktrees: { root: at('paseo-worktrees') } }))
  const source = fs.readFileSync(helper, 'utf8'), seams = /^const home = .*$/m
  assert.match(source, seams)
  write(at('agent-worktree-gc.cjs'), source.replace(seams, `const home = ${JSON.stringify(at('home'))}, PATH = ${JSON.stringify(bin)}, TEMPORARY = [${JSON.stringify(at('tmp'))}]`))
  fs.copyFileSync(path.join(__dirname, 'agent-stop.pl'), at('agent-stop.pl'))
  const run = (args = [], env = {}) => spawnSync(process.execPath, [at('agent-worktree-gc.cjs'), ...args], { encoding: 'utf8', env: { ...process.env, ...env } })
  return { root, at, write, git, run, old }
}

test('removes or archives only merged, clean, unused, old worktrees, and fast-forwards only unused main checkouts', t => {
  const { at, write, git, run, old } = fixture(t)
  git(at(), ['init', '-q', '--bare', '-b', 'main', 'origin.git'])
  git(at(), ['clone', '-q', at('origin.git'), 'seed'])
  write(at('seed/.gitignore'), '*.log\n')
  git(at('seed'), ['add', '.gitignore'])
  git(at('seed'), ['commit', '-qm', 'init'])
  git(at('seed'), ['push', '-q', 'origin', 'main'])
  for (const name of ['app', 'lib', 'tool']) git(at(), ['clone', '-q', at('origin.git'), `code/${name}`])
  const app = at('code/app')
  const worktree = (name, dir, { commit = true, env = old, merge = false } = {}) => {
    git(app, ['worktree', 'add', '-q', '-b', name, dir, 'origin/main'], env)
    if (commit) git(dir, ['commit', '-q', '--allow-empty', '-m', name], env)
    if (merge) git(dir, ['push', '-q', 'origin', `${name}:main`])
    fs.utimesSync(path.join(dir, '.git'), ...(env === old ? [new Date(old.GIT_COMMITTER_DATE), new Date(old.GIT_COMMITTER_DATE)] : [new Date(), new Date()]))
    return dir
  }
  const paths = {
    merged: worktree('merged', `${app}/.claude/worktrees/merged`, { merge: true }),
    squash: worktree('squash', at('paseo-worktrees/x1/squash')),
    stale: worktree('stale', at('paseo-worktrees/x1/stale')),
    closed: worktree('closed', at('paseo-worktrees/x1/closed')),
    dirty: worktree('dirty', `${app}/.claude/worktrees/dirty`, { commit: false }),
    busy: worktree('busy', `${app}/.claude/worktrees/busy`, { commit: false }),
    active: worktree('active', at('paseo-worktrees/x1/active'), { commit: false }),
    young: worktree('young', `${app}/.claude/worktrees/young`, { commit: false, env: {} }),
    unmerged: worktree('unmerged', `${app}/.claude/worktrees/unmerged`),
    temporary: worktree('temporary', at('tmp/temporary'), { commit: false }),
    missing: worktree('missing', `${app}/.claude/worktrees/missing`, { commit: false }),
    outer: worktree('outer', at('paseo-worktrees/x1/outer'), { commit: false }),
    hidden: worktree('hidden', `${app}/.claude/worktrees/hidden`, { commit: false }),
  }
  // A local edit that git status does not show.
  git(paths.hidden, ['update-index', '--skip-worktree', '.gitignore'])
  write(`${paths.hidden}/.gitignore`, '*.log\nlocal edit\n')
  // A native subagent worktree inside a worker worktree. Its changes keep the outer worktree too.
  paths.inner = worktree('inner', `${paths.outer}/.claude/worktrees/inner`, { commit: false })
  write(`${paths.inner}/work.txt`, 'uncommitted\n')
  git(app, ['worktree', 'add', '-q', '--detach', `${app}/.claude/worktrees/detached`, 'origin/main'])
  paths.detached = `${app}/.claude/worktrees/detached`
  fs.utimesSync(path.join(paths.detached, '.git'), new Date(old.GIT_COMMITTER_DATE), new Date(old.GIT_COMMITTER_DATE))
  write(`${paths.merged}/build.log`, 'ignored files do not count\n')
  write(`${paths.dirty}/new.txt`, 'untracked\n')
  fs.rmSync(paths.missing, { recursive: true })
  const squashHead = git(paths.squash, ['rev-parse', 'HEAD'])
  write(at('gh/squash.json'), JSON.stringify([{ number: 7, state: 'MERGED', headRefOid: squashHead }]))
  // The PR merged an earlier head. The local branch has a newer commit that only this worktree holds.
  write(at('gh/stale.json'), JSON.stringify([{ number: 8, state: 'MERGED', headRefOid: git(paths.stale, ['rev-parse', 'HEAD~1']) }]))
  write(at('gh/closed.json'), JSON.stringify([{ number: 9, state: 'CLOSED', headRefOid: git(paths.closed, ['rev-parse', 'HEAD']) }]))
  write(at('lsof.txt'), `p1\nfcwd\nn${paths.busy}/src\np2\nfcwd\nn${at('code/lib')}\n`)
  write(at('workspaces.json'), JSON.stringify([
    { workspaceId: 'wks_squash', isolation: 'worktree', status: 'attention', cwd: paths.squash },
    { workspaceId: 'wks_active', isolation: 'worktree', status: 'attention', cwd: paths.active },
  ]))
  // Paseo reports the active agent through a symlink. The worktree paths are real paths.
  fs.symlinkSync(at('paseo-worktrees'), at('link'))
  write(at('agents.json'), JSON.stringify([{ status: 'idle', cwd: paths.squash, waitingOn: 0 }, { status: 'idle', cwd: at('link/x1/active'), waitingOn: 1 }]))
  // All main checkouts are behind their upstream, which adds notes.log. A process uses lib. tool has an ignored local notes.log.
  git(at('seed'), ['pull', '-q', 'origin', 'main'])
  write(at('seed/notes.log'), 'upstream\n')
  git(at('seed'), ['add', '-f', 'notes.log'])
  git(at('seed'), ['commit', '-q', '-m', 'upstream'])
  git(at('seed'), ['push', '-q', 'origin', 'main'])
  for (const name of ['app', 'lib', 'tool']) git(at('code', name), ['fetch', '-q'])
  write(at('code/tool/notes.log'), 'local notes\n')
  const appHead = git(app, ['rev-parse', 'HEAD'])
  const expected = {
    merged: 'would remove', squash: 'would archive wks_squash', stale: 'keep: not merged', closed: 'keep: not merged', dirty: 'keep: dirty', busy: 'keep: process inside',
    active: 'keep: Paseo agent active', young: 'keep: changed in the last 24h', unmerged: 'keep: not merged',
    temporary: 'keep: temporary directory', missing: 'keep: path missing', detached: 'keep: detached',
    outer: 'keep: contains a worktree', inner: 'keep: dirty', hidden: 'keep: skip-worktree or assume-unchanged files',
  }
  const action = (output, dir) => {
    const line = output.split('\n').find(line => line.split(/\s+/)[1] === dir)
    assert.ok(line, `no row for ${dir}\n${output}`)
    return line.slice(line.lastIndexOf('  ') + 2)
  }

  // A caller-controlled Git environment must not redirect the scan.
  const dry = run([], { GIT_DIR: at('seed/.git'), GIT_WORK_TREE: at('seed') })
  assert.equal(dry.status, 0, dry.stderr)
  for (const [name, text] of Object.entries(expected)) assert.equal(action(dry.stdout, paths[name]), text, name)
  assert.equal(action(dry.stdout, app), 'would fast-forward 2 to origin/main')
  assert.equal(action(dry.stdout, at('code/lib')), 'skip: process or Paseo agent inside')
  assert.equal(action(dry.stdout, at('code/tool')), 'skip: upstream adds a file at a path of an ignored local file')
  assert.match(dry.stdout, /\n15 linked worktrees, 2 safe to remove\. Dry run/)
  assert.ok(fs.existsSync(paths.merged) && !fs.existsSync(at('archived.log')))
  assert.equal(git(app, ['rev-parse', 'HEAD']), appHead)

  // Without an answer from lsof or Paseo, or without the paseo CLI while ~/.paseo exists, nothing is safe.
  for (const [file, broken] of [['lsof.txt', ''], ['workspaces.json', 'not json'], ['bin/paseo', null]]) {
    const saved = fs.readFileSync(at(file), 'utf8')
    if (broken === null) fs.rmSync(at(file)); else fs.writeFileSync(at(file), broken)
    const refused = run(['--apply'])
    assert.equal(refused.status, 1, file)
    assert.match(refused.stderr, /Nothing changed/)
    fs.writeFileSync(at(file), saved, { mode: 0o755 })
  }
  assert.ok(fs.existsSync(paths.merged))

  const applied = run(['--apply'])
  assert.equal(applied.status, 0, applied.stderr)
  assert.equal(action(applied.stdout, paths.merged), 'removed')
  assert.equal(action(applied.stdout, paths.squash), 'archived wks_squash; Paseo kept the directory')
  assert.equal(fs.existsSync(paths.merged), false)
  assert.equal(fs.readFileSync(at('archived.log'), 'utf8'), 'wks_squash\n')
  for (const name of Object.keys(expected).filter(name => !['merged', 'missing'].includes(name))) assert.ok(fs.existsSync(paths[name]), `${name} must stay`)
  for (const name of ['merged', 'squash', 'stale']) assert.equal(git(app, ['branch', '--list', name]).replace(/^[*+ ]+/, ''), name, `branch ${name} must stay`)
  assert.equal(git(app, ['rev-parse', 'HEAD']), git(app, ['rev-parse', 'origin/main']))
  assert.match(action(applied.stdout, app), /^fast-forwarded 2 to origin\/main$/)
  for (const name of ['lib', 'tool']) assert.notEqual(git(at('code', name), ['rev-parse', 'HEAD']), git(at('code', name), ['rev-parse', 'origin/main']), name)
  assert.equal(fs.readFileSync(at('code/tool/notes.log'), 'utf8'), 'local notes\n')
  // The record of the missing worktree waits for a decision: no prune in its repository.
  assert.match(git(app, ['worktree', 'list', '--porcelain']), /\.claude\/worktrees\/missing\n/)
})
