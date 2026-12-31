#!/usr/bin/env node
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const net = require('node:net')
const process = require('node:process')
const { randomBytes } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const { stripVTControlCharacters } = require('node:util')

function directory(value) {
 const absolute = path.resolve(value)
 if (fs.realpathSync(absolute) !== absolute || !fs.lstatSync(absolute).isDirectory()) throw Error('Database paths must be physical directories without symlinks.')
 return absolute
}
function fixtureRoot() {
 const root = path.join(fs.realpathSync(os.tmpdir()), 'agent-toolkit-fixtures')
 fs.mkdirSync(root, { recursive: true, mode: 0o700 })
 directory(root)
 fs.chmodSync(root, 0o700)
 return root
}
// Prepared data folders, the clusters that build them, and their running copies. A sandboxed command cannot write here.
// In the temporary directory, it could replace the data folder of a copy with a link to a template during the start.
function templateRoot() {
 const root = path.join(fs.realpathSync(os.userInfo().homedir), '.local/state/agent-toolkit/pg-templates')
 // A part of this path can be a link, for example ~/.local from a dotfiles repository.
 try { return fs.realpathSync(root) } catch (error) { if (error.code === 'ENOENT') return root; throw error }
}
// The Homebrew version in the name includes the package revision, so an upgrade never reuses an old folder.
const templatePath = (bin, key, profile) => path.join(templateRoot(), `${key}-${path.basename(path.dirname(bin))}-${profile}`)
// Age counts from the last use. Rename first, so an interrupted removal never looks like a complete folder.
function removeOldTemplates() {
 let names
 try { names = fs.readdirSync(templateRoot()) } catch { return }
 for (const name of names.filter(name => /^[a-f0-9]{16,64}-/.test(name))) {
  const template = path.join(templateRoot(), name), removed = `${template.replace(/\.removed$/, '')}.removed`
  // Another start can remove the same folder at the same time.
  try {
   if (template !== removed) {
    if (Date.now() - fs.statSync(template).mtimeMs <= 24 * 60 * 60 * 1000) continue
    fs.renameSync(template, removed)
   }
   fs.rmSync(removed, { recursive: true, force: true })
  } catch {}
 }
}
function fixtureRoots(primary) {
 const roots = [primary, templateRoot(), path.join(os.userInfo().homedir, 'Code/.agent-toolkit-scratch/agent-toolkit-fixtures')]
 const add = value => {
  try { roots.push(path.join(fs.realpathSync(value), 'agent-toolkit-fixtures')) } catch {}
 }
 add(os.tmpdir())
 if (os.platform() === 'darwin') {
  try { add(execFileSync('/usr/bin/getconf', ['DARWIN_USER_TEMP_DIR'], { encoding: 'utf8', timeout: 5000 }).trim()) } catch {}
 }
 try {
  const temporary = fs.realpathSync('/tmp')
  for (const name of fs.readdirSync(temporary).filter(name => /^claude-[A-Za-z0-9._-]+$/.test(name))) {
   const candidate = path.join(temporary, name)
   try {
    if (fs.realpathSync(candidate) === candidate && fs.lstatSync(candidate).isDirectory()) roots.push(path.join(candidate, 'agent-toolkit-fixtures'))
   } catch {}
  }
 } catch {}
 return [...new Set(roots)]
}
function fixturePath(candidates, id) {
 const matches = []
 for (const fixtures of candidates) {
  const root = path.join(fixtures, id)
  if (fs.existsSync(root)) matches.push(directory(root))
 }
 if (matches.length !== 1) throw Error(matches.length ? 'Fixture ID is ambiguous across fixture roots.' : 'Fixture ID does not exist.')
 return matches[0]
}
function binaries(major) {
 const candidates = [`/opt/homebrew/opt/postgresql@${major}/bin`, `/usr/local/opt/postgresql@${major}/bin`].filter(fs.existsSync)
 if (candidates.length !== 1) throw Error(`Expected exactly one existing Homebrew PostgreSQL ${major} installation. This helper never installs or upgrades it.`)
 const bin = fs.realpathSync(candidates[0])
 const prefix = candidates[0].split(`/opt/postgresql@${major}/`)[0]
 if (!bin.startsWith(`${prefix}/Cellar/postgresql@${major}/`) || !bin.endsWith('/bin')) throw Error('PostgreSQL installation resolves outside its Homebrew formula.')
 for (const name of ['postgres', 'initdb', 'pg_ctl', 'psql']) {
  const file = path.join(bin, name)
  if (fs.realpathSync(file) !== file || !fs.statSync(file).isFile()) throw Error(`Expected regular PostgreSQL ${major} executables.`)
 }
 return bin
}
function environment(root) {
 // Do not inherit PG*, loader overrides, shell startup files, or credential locations.
 return { HOME: root, TMPDIR: root, PATH: '/usr/bin:/bin', LANG: 'C', LC_ALL: 'C' }
}
function run(bin, name, args, root, input) {
 try {
  return execFileSync(path.join(bin, name), args, { cwd: root, env: environment(root), input, encoding: 'utf8', timeout: 45000, maxBuffer: 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] }).trim()
 } catch (error) {
  error.pgTestCommand = name
  throw error
 }
}
function file(root, name) {
 const target = path.join(root, name)
 if (fs.lstatSync(target).isSymbolicLink() || !fs.statSync(target).isFile()) throw Error('Database records must be regular files.')
 return target
}
function save(root, state) {
 const temporary = path.join(root, `state-${randomBytes(8).toString('hex')}.json`)
 fs.writeFileSync(temporary, JSON.stringify(state), { flag: 'wx', mode: 0o600 })
 fs.renameSync(temporary, path.join(root, 'pg-test.json'))
}
// UTC keeps a recorded lstart comparable after a time zone or daylight saving change.
function ps(root, pid, field) {
 try {
  return execFileSync('/bin/ps', ['-ww', '-p', String(pid), '-o', `${field}=`], { encoding: 'utf8', timeout: 5000, env: { ...environment(root), TZ: 'UTC' } }).trim()
 } catch (error) {
  if (error.code === 'EPERM') throw Error('Process inspection was denied. Use the provider native permission approval or run pg-test from a trusted human terminal.')
  throw error
 }
}
const pause = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
// An exiting postmaster removes its PID file first, and then macOS ps shows it as "(postgres)" without arguments.
// Both states normally end in milliseconds, so wait for the exit before a refusal. Nothing is signaled here.
// Scans of many fixtures call inspect directly, so a bad record cannot delay them.
function identity(root, state, major) {
 const deadline = Date.now() + 5_000
 for (;;) {
  try { return inspect(root, state, major) } catch (error) {
   if (!error.exiting || Date.now() >= deadline) throw error
  }
  pause()
 }
}
function inspect(root, state, major) {
 if (!fs.existsSync(path.join(root, 'data')) && !state.pid) return false
 const data = directory(path.join(root, 'data'))
 const version = path.join(data, 'PG_VERSION')
 if (!fs.existsSync(version) && !state.pid) return false
 if (fs.readFileSync(file(data, 'PG_VERSION'), 'utf8').trim() !== major) throw Error(`Not a PostgreSQL ${major} test cluster.`)
 const pidFile = path.join(data, 'postmaster.pid')
 if (!fs.existsSync(pidFile)) {
  if (state.pid) {
   let command
   try { command = ps(root, state.pid, 'command') } catch (error) { if (error.status === 1) return false; throw error }
   throw Object.assign(Error('Recorded postmaster process still exists without its PID file. Preserve the cluster for inspection.'), { exiting: [`${state.bin}/postgres -D ${data}`, '(postgres)'].includes(command) })
  }
  return false
 }
 let lines
 try {
  lines = fs.readFileSync(file(data, 'postmaster.pid'), 'utf8').split('\n')
 } catch (error) {
  if (error.code === 'ENOENT') return false
  throw error
 }
 if (!/^\d+$/.test(lines[0]) || lines[1] !== data || !/^\d+$/.test(lines[2]) || lines[3] !== String(state.port)) throw Error('Postmaster identity does not match this test cluster.')
 const pid = Number(lines[0])
 if (pid <= 1 || state.pid && (state.pid !== pid || state.started !== lines[2])) throw Error('Postmaster identity changed; preserve the cluster for inspection.')
 let command
 try {
  command = ps(root, pid, 'command')
 } catch (error) {
  if (error.status === 1) return false
  throw error
 }
 if (command !== `${state.bin}/postgres -D ${data}`) throw Object.assign(Error('Refusing to control a process outside this test cluster.'), { exiting: command === '(postgres)' })
 return { pid, started: lines[2] }
}
function processStarted(root, pid) {
 try {
  const started = ps(root, pid, 'lstart')
  if (started) return started
 } catch (error) {
  if (error.status !== 1) throw error
 }
 // An absent owner allows cleanup, so confirm it without ps.
 try { process.kill(pid, 0) } catch (error) { if (error.code === 'ESRCH') return undefined }
 throw Error(`The start time of process ${pid} is unavailable.`)
}
// Records are persisted and listed, and arguments can hold credentials. Keep only the program and a script path.
function commandName(root, pid) {
 const command = ps(root, pid, 'command')
 return /^\S+(?: [\w./@+][\w./@+-]*\.(?:[cm]?[jt]s|py|rb|pl|sh)(?= |$))?/.exec(command)?.[0].slice(0, 300)
}
// The direct parent is often the shell of one tool call, so the default owner is the agent process above it.
function agentProcess(root) {
 try {
  for (let pid = process.ppid, depth = 0; pid > 1 && depth < 32; depth += 1) {
   const name = path.basename(ps(root, pid, 'comm'))
   if (name === 'claude' || name === 'codex') return { pid, name }
   pid = Number(ps(root, pid, 'ppid'))
  }
 } catch (error) { if (error.status !== 1) throw error }
 return undefined
}
function fixtureOwner(root, agent) {
 const declared = process.env.PG_TEST_OWNER_PID
 if (declared && !/^[1-9]\d{0,9}$/.test(declared) || declared === '1') throw Error('PG_TEST_OWNER_PID must be the PID of the process that uses the fixture.')
 const pid = declared ? Number(declared) : agent?.pid
 if (!pid) return undefined
 const started = processStarted(root, pid)
 if (!started) throw Error(`Fixture owner process ${pid} is not running.`)
 return { pid, started }
}
// Information for pg-test list. Cleanup decisions use only the owner PID and its start time.
function fixtureOrigin(root, nearest) {
 const identifier = value => /^[\w.:-]{1,100}$/.test(value ?? '') ? value : undefined
 // A nested agent inherits the variables of its parent, so use the one that belongs to the nearest agent process.
 const agent = identifier(nearest?.name === 'codex' ? process.env.CODEX_THREAD_ID : nearest ? process.env.CLAUDE_CODE_SESSION_ID : undefined)
 let command, cwd
 try { cwd = process.cwd() } catch {}
 try { command = commandName(root, process.ppid) } catch (error) { if (error.status !== 1) throw error }
 return { agent, paseo_agent: identifier(process.env.PASEO_AGENT_ID), cwd, pid: process.ppid, command }
}
function validState(state, major) {
 const owner = state.owner
 return state.version === 1 && state.bin === binaries(major) && Number.isInteger(state.port) && state.port >= 1024 && state.port <= 65535 && (state.socket === undefined || typeof state.socket === 'string' && path.isAbsolute(state.socket)) && (owner === undefined || typeof owner === 'object' && Number.isInteger(owner.pid) && owner.pid > 1 && typeof owner.started === 'string' && owner.started.length > 0)
}
function ownerState(root, owner) {
 if (!owner) return 'unknown'
 const started = processStarted(root, owner.pid)
 if (!started) return 'dead'
 // Records with a session come from an older version that stored the start time in local time.
 if (owner.session !== undefined) return 'unknown'
 return started === owner.started ? 'alive' : 'dead'
}
const ownerIsRunning = (root, owner) => ownerState(root, owner) !== 'dead'
function stop(root, state, major) {
 const running = identity(root, state, major)
 if (!running) return
 // Signal the verified PID. pg_ctl would read postmaster.pid again from this agent-writable directory.
 // SIGINT is the PostgreSQL fast shutdown, the same as pg_ctl -m fast. ESRCH means it already stopped.
 try { process.kill(running.pid, 'SIGINT') } catch (error) { if (error.code !== 'ESRCH') throw error }
 const deadline = Date.now() + 30_000
 while (identity(root, state, major)) {
  if (Date.now() >= deadline) throw Error('PostgreSQL did not stop. Preserve its files.')
  pause()
 }
}
function releaseStoppedFiles(root, state, candidates) {
 const data = path.join(root, 'data'), log = path.join(root, 'postgres.log')
 const socketName = `agent-pg-${path.basename(root).slice(5)}`
 const socket = path.resolve(state.socket ?? path.join(path.dirname(path.dirname(root)), socketName))
 // Check every existing path before deleting any. Missing historical sockets need no action.
 const exists = target => {
  try { fs.lstatSync(target); return true } catch (error) { if (error.code === 'ENOENT') return false; throw error }
 }
 const hasData = exists(data), hasLog = exists(log), hasSocket = exists(socket)
 if (hasData) directory(data)
 if (hasLog) file(root, 'postgres.log')
 if (hasSocket) {
  // A build record is outside the sandbox, so its socket path is reliable, also with the TMPDIR of another session.
  const socketRoots = new Set(path.dirname(root) === templateRoot() ? [path.dirname(socket)] : candidates.filter(fixtures => fixtures !== templateRoot()).map(fixtures => path.resolve(path.dirname(fixtures))))
  if (path.basename(socket) !== socketName || !socketRoots.has(path.dirname(socket))) throw Error('Socket directory is outside the fixture roots.')
  directory(socket)
 }
 const changed = hasData || hasLog || hasSocket || state.pid !== undefined || state.started !== undefined || state.owner !== undefined || state.ready !== false
 // Persist the stopped identity first so a partial removal remains safe to repeat.
 delete state.pid
 delete state.started
 delete state.owner
 state.ready = false
 if (changed) save(root, state)
 if (hasSocket) fs.rmSync(socket, { recursive: true })
 if (hasData) fs.rmSync(data, { recursive: true })
 if (hasLog) fs.unlinkSync(log)
}
// automatic: the cleanup before a start. It never stops a running ownerless cluster; only a human gc does that.
function garbageCollect(candidates, automatic = false) {
 const summary = { status: 'complete', checked: 0, stopped: [], deleted: [], preserved: [] }
 for (const candidate of candidates) {
  if (!fs.existsSync(candidate)) continue
  let fixtures
  try { fixtures = directory(candidate) } catch (error) {
   summary.preserved.push({ path: candidate, error: error.message })
   continue
  }
  let ids
  try { ids = fs.readdirSync(fixtures).filter(name => /^pg18-[A-Za-z0-9]{6}$/.test(name)) } catch (error) {
   summary.preserved.push({ path: fixtures, error: error.message })
   continue
  }
  for (const id of ids) {
   summary.checked += 1
   const candidateRoot = path.join(fixtures, id)
   try {
    const root = directory(candidateRoot)
    const record = path.join(root, 'pg-test.json')
    if (!fs.existsSync(record)) {
     // A start that ended before its first save leaves an empty directory. rmdirSync fails if it has content.
     if (fs.readdirSync(root).length === 0 && Date.now() - fs.statSync(root).mtimeMs > 2 * 60 * 60 * 1000) { fs.rmdirSync(root); summary.deleted.push({ id, path: root }); continue }
     throw Error('Missing test database record.')
    }
    const major = id.slice(2, 4)
    const state = JSON.parse(fs.readFileSync(file(root, 'pg-test.json'), 'utf8'))
    if (!validState(state, major)) throw Error('Invalid or changed test database record.')
    const running = inspect(root, state, major)
    if (running) {
     let reclaim = state.owner ? !ownerIsRunning(root, state.owner) : false
     if (!state.owner) {
      if (automatic) continue
      if (!/^\d+$/.test(running.started)) throw Error('Postmaster start time is invalid.')
      reclaim = Date.now() - Number(running.started) * 1000 > 2 * 60 * 60 * 1000
     }
     if (reclaim) {
      stop(root, state, major)
      releaseStoppedFiles(root, state, candidates)
      summary.stopped.push({ id, path: root })
     }
     continue
    }
    if (state.owner) {
     if (ownerIsRunning(root, state.owner)) continue
     releaseStoppedFiles(root, state, candidates)
     continue
    }
    const age = Date.now() - fs.statSync(record).mtimeMs
    // Another ownerless start may still be creating its socket or running initdb.
    if (!state.pid && !state.ready && age <= 2 * 60 * 60 * 1000) continue
    releaseStoppedFiles(root, state, candidates)
    if (age <= 3 * 24 * 60 * 60 * 1000) continue
    fs.rmSync(root, { recursive: true })
    summary.deleted.push({ id, path: root })
   } catch (error) {
    summary.preserved.push({ id, path: candidateRoot, error: error.message })
   }
  }
 }
 return summary
}
// Read-only. Stopped fixtures that keep only their record are left out.
function list(candidates) {
 const fixtures = []
 for (const candidate of candidates) {
  let ids
  try { ids = fs.readdirSync(directory(candidate)).filter(name => /^pg18-[A-Za-z0-9]{6}$/.test(name)) } catch (error) {
   if (error.code !== 'ENOENT') fixtures.push({ path: candidate, status: 'unknown', error: error.message })
   continue
  }
  for (const id of ids) {
   const root = path.join(candidate, id)
   const entry = { id, path: root, status: 'unknown' }
   try {
    directory(root)
    const record = file(root, 'pg-test.json')
    const state = JSON.parse(fs.readFileSync(record, 'utf8'))
    if (!state.pid && !fs.existsSync(path.join(root, 'data'))) continue
    const started = state.started ? Number(state.started) * 1000 : fs.statSync(record).mtimeMs
    const plain = value => typeof value === 'string' ? value.slice(0, 300) : typeof value === 'number' ? value : undefined
    const { agent, paseo_agent, cwd, pid, command } = state.origin ?? {}
    Object.assign(entry, { profile: plain(state.profile), port: plain(state.port), started: new Date(started).toISOString(), age_seconds: Math.round((Date.now() - started) / 1000), cwd: plain(cwd), owner: { state: 'unknown', agent: plain(agent), paseo_agent: plain(paseo_agent), pid: plain(state.owner?.pid), started: plain(state.owner?.started) }, started_by: { pid: plain(pid), command: plain(command) } })
    if (!validState(state, id.slice(2, 4))) throw Error('Invalid or changed test database record.')
    entry.owner.state = ownerState(root, state.owner)
    entry.status = !inspect(root, state, id.slice(2, 4)) ? 'stopped' : state.ready ? 'running' : 'incomplete'
   } catch (error) {
    // A fixture can disappear while this command reads it.
    if (error.code === 'ENOENT' && !fs.existsSync(root)) continue
    // A JSON parse error quotes the content of the file.
    entry.error = error instanceof SyntaxError ? 'Invalid test database record.' : error.message
   }
   fixtures.push(entry)
  }
 }
 return { fixtures }
}
function listText({ fixtures }) {
 const age = seconds => seconds === undefined ? '-' : seconds < 3600 ? `${Math.floor(seconds / 60)}m` : `${Math.floor(seconds / 3600)}h${Math.floor(seconds % 3600 / 60)}m`
 const rows = [['ID', 'STATUS', 'OWNER', 'OWNER PID', 'AGENT', 'PORT', 'PROFILE', 'AGE', 'CWD'], ...fixtures.map(item => [item.id ?? '-', item.status, item.owner?.state ?? 'unknown', item.owner?.pid ?? '-', item.owner?.agent ?? '-', item.port ?? '-', item.profile ?? '-', age(item.age_seconds), item.cwd ?? item.path])]
  .map(row => row.map(value => String(value).replace(/[^\x20-\x7e]/g, '?')))
 const widths = rows[0].map((_, column) => Math.max(...rows.map(row => row[column].length)))
 return rows.map(row => row.map((value, column) => value.padEnd(widths[column])).join('  ').trimEnd()).join('\n')
}
const templateKey = /^[a-f0-9]{16,64}$/
// pg-test runs outside the agent sandbox. Never add a setting that names a command, library, file, or address.
// Never add statement logging: the log would contain the role password from the bootstrap. Timeouts can cancel the bootstrap, and clients can set them.
const allowedSettings = new Set(['autovacuum', 'deadlock_timeout', 'default_statistics_target', 'effective_cache_size', 'fsync', 'full_page_writes', 'jit', 'maintenance_work_mem', 'max_connections', 'max_locks_per_transaction', 'max_parallel_workers', 'max_parallel_workers_per_gather', 'max_pred_locks_per_transaction', 'max_prepared_transactions', 'max_replication_slots', 'max_wal_senders', 'max_wal_size', 'max_worker_processes', 'random_page_cost', 'shared_buffers', 'synchronous_commit', 'temp_buffers', 'track_io_timing', 'wal_level', 'work_mem'])
// Returns the postgresql.conf lines and the template option, or undefined if an argument is unknown.
function startOptions(options) {
 const lines = ['max_locks_per_transaction = 256']
 let build = false, key
 for (let index = 0; index < options.length; index += 2) {
  if (options[index] === '--build-template' && !build && !key) { build = true; index -= 1; continue }
  if (options[index] === '--template' && !build && !key && templateKey.test(options[index + 1] ?? '')) { key = options[index + 1]; continue }
  const match = /^([a-z_]+)=(-?[A-Za-z0-9._]+)$/.exec(options[index + 1] ?? '')
  if (options[index] !== '--set' || !match) return undefined
  if (!allowedSettings.has(match[1])) throw Error(`Server setting ${match[1]} is not allowed. Allowed settings: ${[...allowedSettings].join(', ')}.`)
  lines.push(`${match[1]} = '${match[2]}'`)
 }
 return { settings: lines.join('\n'), build, key }
}
function sharedMemoryExhausted() {
 let usage = ''
 try {
  const used = execFileSync('/usr/bin/ipcs', ['-m'], { encoding: 'utf8', timeout: 5000 }).match(/^m\s/gm)?.length ?? 0
  usage = ` (${used} of ${execFileSync('/usr/sbin/sysctl', ['-n', 'kern.sysv.shmmni'], { encoding: 'utf8', timeout: 5000 }).trim()} in use)`
 } catch {}
 return `\nThe system has no free shared memory ID${usage}. Each running PostgreSQL cluster uses one. Run pg-test list --text to find running fixtures and their owners. Stop only your own fixtures.`
}
function freePort() {
 return new Promise((resolve, reject) => {
  const server = net.createServer()
  server.once('error', reject)
  server.listen(0, '127.0.0.1', () => {
   const port = server.address().port
   server.close(error => error ? reject(error) : resolve(port))
  })
 })
}
const quote = value => `'${value.replaceAll('\\', '\\\\').replaceAll("'", "''")}'`
// Turns a stopped --build-template cluster into the source for later copies.
function saveTemplate(roots, id, key) {
 const root = fixturePath([templateRoot()], id), major = id.slice(2, 4), data = path.join(root, 'data')
 const state = JSON.parse(fs.readFileSync(file(root, 'pg-test.json'), 'utf8'))
 if (!validState(state, major) || !state.ready) throw Error('Invalid or incomplete template cluster. Preserve it for inspection.')
 // This rename also claims the build, so a second save of the same ID fails here.
 const config = path.join(root, 'saved.conf')
 fs.renameSync(file(root, 'initdb.conf'), config)
 // The cleanup of a parallel start removes a stopped cluster without a living owner, so own it until the end.
 state.owner = { pid: process.pid, started: processStarted(root, process.pid) }
 save(root, state)
 stop(root, state, major)
 if (fs.readdirSync(path.join(data, 'pg_tblspc')).length) throw Error('A template cannot contain tablespaces, because their links point outside the copy.')
 // Its locks would return in each copy and block the bootstrap.
 if (fs.readdirSync(path.join(data, 'pg_twophase')).length) throw Error('A template cannot contain prepared transactions.')
 // Single-user mode opens no port or socket. The fixture role does not own the postgres database.
 // No VACUUM or ANALYZE: a copy must give the same query plans as a server that ran the migrations itself.
 run(state.bin, 'postgres', ['--single', '-D', data, '-c', 'exit_on_error=on', 'postgres'], root, 'ALTER ROLE toolkit_test PASSWORD NULL;\nALTER ROLE toolkit_admin LOGIN;\n')
 fs.renameSync(config, path.join(data, 'postgresql.conf'))
 fs.rmSync(path.join(data, 'postmaster.opts'), { force: true })
 const template = templatePath(state.bin, key, state.profile)
 fs.utimesSync(data, new Date(), new Date())
 // The first of several parallel builds wins. A rename never replaces a folder with content.
 let status = 'saved'
 try { fs.renameSync(data, template) } catch (error) {
  if (!['ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error
  status = 'already exists'
  fs.utimesSync(template, new Date(), new Date())
 }
 releaseStoppedFiles(root, state, roots)
 return { id, status, template: key, path: template }
}
async function main(args) {
 const [action, id] = args
 const starting = action === 'start' || action === 'start-admin' || action === 'start-migration'
 const collecting = action === 'gc', listing = action === 'list'
 const saving = action === 'save-template'
 const options = starting ? startOptions(args.slice(1)) : undefined
 if (!['start', 'start-admin', 'start-migration', 'save-template', 'status', 'stop', 'list', 'gc'].includes(action) || (starting ? !options : saving ? args.length !== 3 || !/^pg18-[A-Za-z0-9]{6}$/.test(id) || !templateKey.test(args[2]) : listing ? args.length > 2 || args.length === 2 && id !== '--text' : collecting ? args.length !== 1 : args.length !== 2 || !/^pg18-[A-Za-z0-9]{6}$/.test(id))) throw Error('Usage: pg-test start|start-admin|start-migration [--build-template | --template <key>] [--set name=value]... | pg-test save-template <id> <key> | pg-test list [--text] | pg-test status <id> | pg-test stop <id> | pg-test gc. New clusters use PostgreSQL 18. A key is 16 to 64 hexadecimal characters. No raw commands, paths or SQL.')
 const fixtures = fixtureRoot()
 const roots = fixtureRoots(fixtures)
 if (collecting) return garbageCollect(roots)
 if (saving) return saveTemplate(roots, id, args[2])
 if (listing) return id ? listText(list(roots)) : list(roots)
 const major = starting ? '18' : id.slice(2, 4)
 if (!starting) {
  const root = fixturePath(roots, id)
  let state = JSON.parse(fs.readFileSync(file(root, 'pg-test.json'), 'utf8'))
  if (!validState(state, major)) throw Error('Invalid or changed test database record. Preserve it for inspection.')
  if (action === 'stop') {
   stop(root, state, major)
   releaseStoppedFiles(root, state, roots)
   return { id, status: 'stopped', path: root, files: 'metadata only' }
  }
  const running = identity(root, state, major)
  return { id, status: !running ? 'stopped' : state.ready ? 'running' : 'incomplete', path: root, files: !running && !fs.existsSync(path.join(root, 'data')) ? 'metadata only' : 'retained' }
 }
 // Only the caller's own fixture root. pg-test gc checks every root and runs only from a human terminal.
 garbageCollect([fixtures], true)
 garbageCollect([templateRoot()], true)
 removeOldTemplates()
 const bin = binaries(major)
 const profile = action === 'start-admin' ? 'admin' : action === 'start-migration' ? 'migration' : 'restricted'
 const template = options.key && templatePath(bin, options.key, profile)
 if (template) {
  // A start uses no template that is older than 23 hours, and removal begins at 24. So no start copies a folder during its removal.
  let age = Infinity
  try { age = Date.now() - fs.statSync(directory(template)).mtimeMs } catch (error) { if (error.code !== 'ENOENT') throw error }
  if (age <= 23 * 60 * 60 * 1000) fs.utimesSync(template, new Date(), new Date())
  else {
   throw Object.assign(Error(`Template ${options.key} does not exist for this profile and PostgreSQL version. Build it with --build-template and save-template.`), { exitCode: 3 })
  }
 }
 if (options.build) fs.mkdirSync(templateRoot(), { recursive: true, mode: 0o700 })
 const agent = agentProcess(fixtures)
 const owner = fixtureOwner(fixtures, agent), origin = fixtureOrigin(fixtures, agent)
 const root = fs.mkdtempSync(path.join(options.build || template ? directory(templateRoot()) : fixtures, `pg${major}-`))
 fs.chmodSync(root, 0o700)
 // Keep sockets inside the same session's permitted temporary directory.
 const temporary = os.tmpdir()
 const data = path.join(root, 'data'), socket = path.join(fs.realpathSync(temporary), `agent-pg-${path.basename(root).slice(5)}`)
 const administrative = action === 'start-admin'
 const migration = action === 'start-migration'
 const role = 'toolkit_test'
 const state = { version: 1, bin, port: await freePort(), ready: false, profile, socket, owner, origin }
 save(root, state)
 let operation = 'PostgreSQL version check'
 try {
  if (!run(bin, 'postgres', ['--version'], root).startsWith(`postgres (PostgreSQL) ${major}.`)) throw Error(`Expected PostgreSQL major version ${major}.`)
  operation = 'socket path check'
  if (Buffer.byteLength(path.join(socket, `.s.PGSQL.${state.port}`)) > 103) throw Error('Temporary socket path is too long for this platform.')
  fs.mkdirSync(socket, { mode: 0o700 })
  if (template) {
   operation = 'template copy'
   fs.cpSync(template, data, { recursive: true, mode: fs.constants.COPYFILE_FICLONE })
   fs.writeFileSync(file(data, 'pg_hba.conf'), 'local all toolkit_admin trust\n')
  } else {
   operation = 'initdb'
   run(bin, 'initdb', ['-D', data, '--username=toolkit_admin', '--auth-local=trust', '--auth-host=scram-sha-256', '--encoding=UTF8', '--no-locale'], root)
  }
  if (options.build) fs.copyFileSync(file(data, 'postgresql.conf'), path.join(root, 'initdb.conf'))
  fs.appendFileSync(file(data, 'postgresql.conf'), `\nlisten_addresses = '127.0.0.1'\nport = ${state.port}\nunix_socket_directories = ${quote(socket)}\nunix_socket_permissions = 0700\nssl = off\nlogging_collector = off\n${options.settings}\n`)
  // ponytail: release the temporary port reservation before pg_ctl; a collision fails closed, with no automatic retry.
  operation = 'pg_ctl start'
  run(bin, 'pg_ctl', ['-D', data, '-w', '-t', '30', '-l', path.join(root, 'postgres.log'), 'start'], root)
  Object.assign(state, identity(root, state, major))
  if (!state.pid) throw Error('PostgreSQL started without a verifiable identity.')
  save(root, state)
  const password = randomBytes(24).toString('hex')
  const client = ['-X', '--no-password', '-h', socket, '-p', String(state.port), '-U', 'toolkit_admin', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1']
  operation = 'database bootstrap'
  if (template) run(bin, 'psql', client, root, `ALTER ROLE ${role} PASSWORD '${password}';\n`)
  else run(bin, 'psql', client, root, `CREATE ROLE ${role} LOGIN NOSUPERUSER NOCREATEDB ${administrative ? 'CREATEROLE NOREPLICATION BYPASSRLS' : migration ? 'CREATEROLE NOREPLICATION NOBYPASSRLS' : 'NOCREATEROLE NOREPLICATION NOBYPASSRLS'} PASSWORD '${password}';\n`)
  if (!template) run(bin, 'psql', client, root, `CREATE DATABASE toolkit_test OWNER ${role};\n`)
  run(bin, 'psql', client, root, 'ALTER ROLE toolkit_admin NOLOGIN;\n')
  // The admin profile gives the fixture owner only the extra attributes required to create migration roles.
  fs.writeFileSync(file(data, 'pg_hba.conf'), `local all all reject\nhost ${administrative || migration ? 'all all' : 'toolkit_test toolkit_test'} 127.0.0.1/32 scram-sha-256\nhost all all 0.0.0.0/0 reject\nhost all all ::0/0 reject\n`)
  operation = 'pg_ctl reload'
  run(bin, 'pg_ctl', ['-D', data, 'reload'], root)
  state.ready = true
  save(root, state)
  operation = 'owner process check'
  if (state.owner && !ownerIsRunning(root, state.owner)) {
   stop(root, state, major)
   releaseStoppedFiles(root, state, roots)
   throw Error('Fixture owner process ended during setup.')
  }
  // The URL is returned once, not stored in the lifecycle record or logged by the helper.
  return { id: path.basename(root), status: 'running', path: root, profile: state.profile, database_url: `postgresql://${role}:${password}@127.0.0.1:${state.port}/toolkit_test`, files: 'database files removed on stop; metadata retained for three days' }
 } catch (error) {
  // Never delete an interrupted cluster or try another executable after an error.
  const code = typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? ` (${error.code})` : ''
  const exit = Number.isInteger(error.status) ? error.status : 'unavailable'
  const signal = typeof error.signal === 'string' && /^SIG[A-Z0-9]+$/.test(error.signal) ? `; signal: ${error.signal}` : ''
  let details = error.pgTestCommand ? ` Command: ${error.pgTestCommand}; exit status: ${exit}${signal}.` : ''
  const failure = operation === 'pg_ctl start' && fs.existsSync(path.join(root, 'postgres.log')) ? fs.readFileSync(file(root, 'postgres.log'), 'utf8') : operation === 'initdb' ? String(error.stderr) : ''
  if (/could not create shared memory segment: No space left on device/.test(failure)) details += sharedMemoryExhausted()
  // initdb runs before credential generation. Never emit bootstrap stderr, SQL, argv, or the raw Error message.
  if (operation === 'initdb' && error.stderr) {
   const stderr = stripVTControlCharacters(String(error.stderr)).replace(/[^\x20-\x7e\n\t]/g, '?').trim()
   if (stderr) details += `\ninitdb stderr: ${stderr.slice(0, 2048)}${stderr.length > 2048 ? '\n[truncated]' : ''}`
   if (/could not create shared memory segment: (?:Operation not permitted|Permission denied)/.test(stderr)) {
    details += '\nPostgreSQL shared-memory initialization was denied. Use the provider native approval path or run pg-test from a trusted human terminal. Do not retry through another tool or change server settings to bypass the denial.'
   }
  }
  throw Error(`Test database setup failed during ${operation}${code}. Files retained at ${root}. Use pg-test status ${path.basename(root)} or pg-test stop ${path.basename(root)}. No automatic restart or immediate deletion.${details}`)
 }
}
module.exports = { main }
// Garbage collection affects fixtures of every session, so only a human terminal can request it.
const humanOnly = args => args[0] === 'gc' && !(process.stdin.isTTY && process.stdout.isTTY) ? Promise.reject(Error('pg-test gc runs only from a human terminal. Stop your own fixture with pg-test stop <id>.')) : main(args)
if (require.main === module) humanOnly(process.argv.slice(2)).then(result => console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2)), error => { console.error(error.message); process.exitCode = error.exitCode ?? 1 })
