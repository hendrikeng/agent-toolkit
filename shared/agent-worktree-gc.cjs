#!/usr/bin/env node
'use strict'
// agent-worktree-gc: reports the linked Git worktrees of the repositories under the project roots and the Paseo worktree root.
// Usage: agent-worktree-gc [--apply]
//
// The default is a dry run that changes nothing. --apply archives the Paseo workspaces of each safe worktree through the
// Paseo CLI, removes other safe worktrees with `git worktree remove` (never --force), prunes the Git records in those
// repositories, and fast-forwards clean main checkouts that no process uses. It never deletes a branch or a directory itself.
// Safe means: merged, clean, no process with its working directory inside, no active Paseo agent, and 24 hours without change.
// Programs run from a fixed PATH without a shell, with an allowlist of environment variables. HOME comes from the password
// database, so the caller cannot point Git, gh, or Paseo at other data or load code into them.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const home = os.userInfo().homedir, PATH = '/Applications/Paseo.app/Contents/Resources/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin', TEMPORARY = [os.tmpdir(), '/tmp', '/private/tmp', '/var/folders', '/private/var/folders']
const DAY = 24 * 3600 * 1000

const args = process.argv.slice(2)
if (args.length > 1 || (args.length && args[0] !== '--apply')) { console.error('Usage: agent-worktree-gc [--apply]'); process.exit(2) }
const apply = args[0] === '--apply'
const fatal = message => { console.error(`agent-worktree-gc: ${message}. Nothing changed.`); process.exit(1) }

const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => ['USER', 'LOGNAME', 'LANG', 'LC_ALL', 'TMPDIR', 'SSH_AUTH_SOCK'].includes(key)))
Object.assign(env, { PATH, HOME: home })
const bin = name => PATH.split(':').map(dir => path.join(dir, name)).find(file => { try { fs.accessSync(file, fs.constants.X_OK); return fs.statSync(file).isFile() } catch { return false } })
function run(file, argv, cwd = '/') {
  const result = spawnSync(file, argv, { cwd, env, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 300000 })
  return { ok: result.status === 0, stopped: Boolean(result.error || result.signal), out: (result.stdout ?? '').trim(), err: ((result.stderr ?? '').trim() || result.error?.message || `exit ${result.status}`).split('\n')[0] }
}
const GIT = bin('git') ?? fatal('git not found'), LSOF = bin('lsof') ?? fatal('lsof not found'), GH = bin('gh'), PASEO = bin('paseo')
const git = (cwd, ...argv) => run(GIT, ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '--no-optional-locks', '-C', cwd, ...argv])
const real = file => { try { return fs.realpathSync(file) } catch { return null } }
const inside = (file, root) => file === root || file.startsWith(root + '/')
const short = file => inside(file, home) ? '~' + file.slice(home.length) : file

// Project roots, with the rules and ownership checks of shared/local-config.sh, read by the sibling agent-stop.
const roots = run('/usr/bin/perl', ['-T', path.join(__dirname, 'agent-stop.pl'), '--print-roots', path.join(home, '.config/agent-toolkit/local.env')])
if (!roots.ok) fatal(`cannot read the project roots: ${roots.err}`)
let paseoRoot = null
try { paseoRoot = JSON.parse(fs.readFileSync(path.join(home, '.paseo/config.json'), 'utf8')).worktrees?.root ?? null } catch {}
const repos = new Set()
function walk(dir, depth) {
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  const dotgit = entries.find(entry => entry.name === '.git')
  if (dotgit?.isDirectory()) return repos.add(real(dir))
  if (dotgit?.isFile()) {
    const common = git(dir, 'rev-parse', '--path-format=absolute', '--git-common-dir')
    if (common.ok && path.basename(common.out) === '.git') repos.add(real(path.dirname(common.out)))
    return
  }
  if (depth < 3) for (const entry of entries) if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') walk(path.join(dir, entry.name), depth + 1)
}
for (const root of [...roots.out.split('\n'), ...(typeof paseoRoot === 'string' && path.isAbsolute(paseoRoot) ? [paseoRoot] : [])]) if (root) walk(root, 0)
repos.delete(null)

// Working directories of all processes that this user can see. No answer means no proof, so stop.
function processDirs() {
  const result = run(LSOF, ['-nP', '-w', '-d', 'cwd', '-Fn'])
  const dirs = result.out.split('\n').filter(line => line.startsWith('n/')).map(line => line.slice(1))
  return dirs.length && !result.stopped ? dirs : fatal('cannot read process working directories with lsof')
}
let cwds = processDirs()

// Paseo workspaces and agents. If Paseo is installed but does not answer, ownership is unknown, so stop.
const paseo = (...argv) => run(PASEO, [...argv, '--json', '--home', path.join(home, '.paseo')])
function listPaseo() {
  if (!PASEO) return fs.existsSync(path.join(home, '.paseo')) ? fatal('~/.paseo exists, but the paseo CLI is not in the fixed PATH') : [[], []]
  try {
    return [paseo('workspace', 'ls', '--background'), paseo('ls', '-g', '--background')].map(result => {
      const value = JSON.parse(result.out)
      if (!result.ok || !Array.isArray(value)) throw Error()
      return value.map(item => ({ ...item, cwd: real(item.cwd ?? '') ?? item.cwd })) // lsof and the worktree paths are real paths too.
    })
  }
  catch { return fatal('cannot list Paseo workspaces and agents') }
}
let [workspaces, agents] = listPaseo()
const activeAgent = agent => !['idle', 'closed'].includes(agent.status) || agent.waitingOn > 0 || agent.backgroundWork?.count > 0
const activeWorkspace = workspace => !['done', 'attention'].includes(workspace.status)
const used = own => agents.some(agent => activeAgent(agent) && own(agent.cwd)) || workspaces.some(w => activeWorkspace(w) && own(w.cwd))

const rows = [], mains = [], acted = new Set(), unfetched = new Set()
const age = ms => ms < 2 * DAY ? `${Math.floor(ms / 3600000)}h` : `${Math.floor(ms / DAY)}d`
function merged(repo, branch, head, targets) {
  for (const ref of targets) if (git(repo, 'merge-base', '--is-ancestor', head, ref).ok) return `yes: ${ref.replace('refs/remotes/', '')}`
  if (!GH) return 'unknown: no gh'
  const result = run(GH, ['pr', 'list', '--head', branch, '--state', 'all', '--json', 'number,state,headRefOid', '--limit', '20'], repo)
  let prs
  try { prs = JSON.parse(result.out); if (!result.ok || !Array.isArray(prs)) throw Error() } catch { return 'unknown: gh failed' }
  const open = prs.find(pr => pr.state === 'OPEN')
  if (open) return `no: PR #${open.number} open`
  // A squash merge leaves the branch unmerged. The PR proves the merge only for the exact head that it merged.
  const done = prs.find(pr => pr.state === 'MERGED' && pr.headRefOid === head)
  if (done) return `yes: PR #${done.number} ${done.state.toLowerCase()}`
  return prs.length ? 'no: newer commits than the PR' : 'no'
}

for (const repo of [...repos].sort()) {
  if (apply && !git(repo, 'fetch', '--prune', '--quiet').ok) unfetched.add(repo)
  const list = git(repo, 'worktree', 'list', '--porcelain', '-z')
  if (!list.ok) { rows.push({ repo: short(repo), path: '-', action: `skip: ${list.err}` }); continue }
  const worktrees = list.out.split('\0\0').map(block => Object.fromEntries(block.split('\0').filter(Boolean).map(line => {
    const space = line.indexOf(' ')
    return space < 0 ? [line, true] : [line.slice(0, space), line.slice(space + 1)]
  }))).filter(block => block.worktree)
  const targets = git(repo, 'for-each-ref', '--format=%(refname)', ...['HEAD', 'main', 'master', 'dev', 'develop'].map(name => `refs/remotes/origin/${name}`)).out.split('\n').filter(Boolean)
  const name = path.basename(repo)
  for (const [index, wt] of worktrees.entries()) {
    if (wt.bare) continue
    const row = { repo: name, path: short(wt.worktree), branch: wt.branch?.replace(/^refs\/heads\//, '') ?? '(detached)', dirty: '-', merged: '-', age: '-', procs: '-', paseo: '-' }
    const dir = real(wt.worktree)
    if (dir) {
      // A linked worktree inside this checkout, such as .claude/worktrees/x, is neither a local change nor a use of the checkout.
      const nested = worktrees.filter(other => other !== wt && inside(other.worktree, wt.worktree)).map(other => other.worktree)
      const own = file => inside(file ?? '', dir) && !nested.some(other => inside(file, real(other) ?? other))
      row.changes = () => {
        const status = git(dir, 'status', '--porcelain', '--untracked-files=all')
        return status.ok ? status.out.split('\n').filter(line => line && !(line.startsWith('?? ') && nested.includes(path.join(wt.worktree, line.slice(3).replace(/\/$/, ''))))).length : '?'
      }
      row.dirty = row.changes()
      row.own = own
      row.nested = nested.length
      row.procs = cwds.filter(own).length
      row.active = used(own)
      row.workspaces = workspaces.filter(w => !activeWorkspace(w) && own(w.cwd))
      row.paseo = row.active ? 'active' : row.workspaces.map(w => w.workspaceId).join(' ') || '-'
    }
    if (index === 0) { mains.push({ repo, dir, row }); continue }
    const temporary = dir && TEMPORARY.some(root => inside(dir, real(root) ?? root) || inside(wt.worktree, root))
    if (dir) {
      // The newer of the last commit and the creation of the worktree, so a new worktree on an old commit counts as new.
      const commit = Number(git(dir, 'log', '-1', '--format=%ct').out) * 1000
      let created = 0
      try { created = fs.statSync(path.join(dir, '.git')).mtimeMs } catch {}
      row.idle = Date.now() - Math.max(commit || Date.now(), created)
      row.age = age(row.idle)
    }
    if (dir && !temporary && !wt.detached && row.dirty === 0) row.merged = merged(repo, row.branch, wt.HEAD, targets)
    // Hidden local edits: git status and git worktree remove do not see files marked skip-worktree or assume-unchanged.
    const hidden = () => { const files = git(dir, 'ls-files', '-v'); return !files.ok || files.out.split('\n').some(line => /^[a-zS] /.test(line)) }
    row.reason = !dir ? 'path missing' : wt.prunable !== undefined ? 'broken Git record' : temporary ? 'temporary directory' : wt.detached ? 'detached' : wt.locked !== undefined ? 'locked' : row.nested ? 'contains a worktree'
      : row.dirty !== 0 ? 'dirty' : row.procs ? 'process inside' : row.active ? 'Paseo agent active' : !row.merged.startsWith('yes') ? 'not merged'
      : row.idle < DAY ? 'changed in the last 24h' : hidden() ? 'skip-worktree or assume-unchanged files' : null
    row.repoDir = repo
    row.dir = dir
    row.action = row.reason ? `keep: ${row.reason}` : row.workspaces.length ? `would archive ${row.paseo}` : 'would remove'
    rows.push(row)
  }
}

if (apply) {
  // Fresh answers immediately before the changes.
  cwds = processDirs();
  [workspaces, agents] = listPaseo()
  for (const row of rows.filter(row => row.dir && !row.reason)) {
    if (cwds.some(row.own)) { row.action = 'keep: process inside'; continue }
    if (used(row.own)) { row.action = 'keep: Paseo agent active'; continue }
    if (row.changes() !== 0) { row.action = 'keep: dirty'; continue }
    acted.add(row.repoDir)
    const failed = row.workspaces.map(w => [w.workspaceId, paseo('workspace', 'archive', w.workspaceId)]).filter(([, result]) => !result.ok)
    if (failed.length) { row.action = `failed: archive ${failed.map(([id, result]) => `${id} (${result.err})`).join(', ')}`; continue }
    // Paseo removes the worktree of its own worktree workspace. Archiving a local workspace keeps the directory.
    if (row.workspaces.some(w => w.isolation === 'worktree')) { row.action = `archived ${row.paseo}${fs.existsSync(row.dir) ? '; Paseo kept the directory' : ''}`; continue }
    const removed = git(row.repoDir, 'worktree', 'remove', row.dir)
    row.action = removed.ok ? `${row.workspaces.length ? `archived ${row.paseo}; ` : ''}removed` : `failed: ${removed.err}`
  }
  // Prune also drops the record of a worktree whose path is missing, for example on an unmounted disk. Such a repository waits for a decision.
  for (const repo of acted) if (!rows.some(row => row.repoDir === repo && ['path missing', 'broken Git record'].includes(row.reason))) git(repo, 'worktree', 'prune')
}

for (const { repo, dir, row } of mains) {
  const busy = dir && (cwds.some(row.own) || used(row.own)) ? 'process or Paseo agent inside' : null
  const upstream = dir && git(dir, 'rev-parse', '--abbrev-ref', '@{u}')
  const count = range => Number(git(dir, 'rev-list', '--count', range).out)
  const [ahead, behind] = upstream?.ok ? [count('@{u}..HEAD'), count('HEAD..@{u}')] : []
  // A merge replaces ignored files without a question. Skip if upstream adds a file at the path of a local file.
  // A local file at the path of an added file, or at one of its parent folders, counts.
  const replaces = () => git(dir, 'diff', '--name-only', '-z', '--no-renames', '--diff-filter=A', 'HEAD', '@{u}').out.split('\0').filter(Boolean).some(file => file.split('/').some((_, i, parts) => {
    try { const stat = fs.lstatSync(path.join(dir, ...parts.slice(0, i + 1))); return i === parts.length - 1 || !stat.isDirectory() } catch { return false }
  }))
  const reason = !dir ? 'path missing' : row.branch === '(detached)' ? 'detached' : row.dirty !== 0 ? 'dirty' : busy ?? (unfetched.has(repo) ? 'fetch failed' : !upstream.ok ? 'no upstream' : ahead && behind ? 'diverged' : ahead ? 'ahead of upstream' : !behind ? 'up to date' : replaces() ? 'upstream adds a file at a path of an ignored local file' : null)
  let action = reason ? `skip: ${reason}` : `would fast-forward ${behind} to ${upstream.out}`
  if (apply && !reason) {
    const result = git(dir, 'merge', '--ff-only', '--quiet', '@{u}')
    action = result.ok ? `fast-forwarded ${behind} to ${upstream.out}` : `failed: ${result.err}`
  }
  Object.assign(row, { repo: path.basename(repo), action })
}

function print(title, list, columns) {
  const header = Object.fromEntries(columns.map(column => [column, column.toUpperCase()]))
  const widths = columns.map(column => Math.max(...[header, ...list].map(row => String(row[column] ?? '-').length)))
  console.log(`${title}\n` + [header, ...list].map(row => columns.map((column, i) => String(row[column] ?? '-').padEnd(widths[i])).join('  ').trimEnd()).join('\n'))
}
print('Linked worktrees', rows, ['repo', 'path', 'branch', 'dirty', 'merged', 'age', 'procs', 'paseo', 'action'])
console.log()
print('Main checkouts', mains.map(main => main.row), ['repo', 'path', 'branch', 'dirty', 'action'])
const safe = rows.filter(row => row.dir && !row.reason).length
console.log(`\n${rows.length} linked worktrees, ${safe} safe to remove.${apply ? '' : ' Dry run: nothing changed. Run with --apply to act.'}`)
process.exitCode = [...rows, ...mains.map(main => main.row)].some(row => row.action?.startsWith('failed')) ? 1 : 0
