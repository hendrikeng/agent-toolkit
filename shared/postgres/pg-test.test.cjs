const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const vm = require('node:vm')
const test = require('node:test')

const fixtureHomes = []
test.afterEach(() => { for (const home of fixtureHomes.splice(0)) fs.rmSync(home, { recursive: true, force: true }) })

function fixture(major = '18') {
 const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pg-test-fixture-')))
 fixtureHomes.push(home)
 const shortTmp = path.join(home, 'claude-tmp')
 const scratch = path.join(shortTmp, 'agent-toolkit-fixtures')
 const legacy = path.join(home, 'Code/.agent-toolkit-scratch/agent-toolkit-fixtures')
 let templates = path.join(home, '.local/state/agent-toolkit/pg-templates')
 const systemTmp = path.join(home, 'system-tmp'), darwinTmp = path.join(home, 'darwin-tmp')
 const installed = {
  '/opt/homebrew/opt/postgresql@17/bin': '/opt/homebrew/Cellar/postgresql@17/17.6/bin',
  '/opt/homebrew/opt/postgresql@18/bin': '/opt/homebrew/Cellar/postgresql@18/18.1/bin',
 }
 const bin = installed[`/opt/homebrew/opt/postgresql@${major}/bin`]
 for (const directory of [shortTmp, systemTmp, darwinTmp]) fs.mkdirSync(directory)
 const calls = [], processes = new Map()
 const owner = { pid: 3210, started: 'Tue Sep 29 12:00:00 2026' }, agent = '12345678-1234-1234-1234-123456789abc'
 const shell = { pid: 3211, command: '/bin/zsh -c pg-test start', parent: owner.pid }
 const owners = new Map([[owner.pid, owner.started], [3212, owner.started]])
 let nextPid = 43210, failure = '', failureError, onInitdb, onSingle, foreign = false, longSocket = false, missing = false, ownerDiesOnReload = false, exit = '', unreadable = false, exitingReads = 0, elapsed = 0, serverMajor = major, stopRace = false
 const mockFs = { ...fs,
  chmodSync: (value, mode) => {
   if (![shortTmp, templates].some(root => value.startsWith(root + path.sep))) throw Object.assign(Error('Fixture permission denial outside allowed temp'), { code: 'EPERM' })
   return fs.chmodSync(value, mode)
  },
  existsSync: value => Object.hasOwn(installed, value) ? !missing || installed[value] !== bin : /^\/usr\/local\/opt\/postgresql@(17|18)\/bin$/.test(value) ? false : fs.existsSync(value),
  realpathSync: value => value === '/tmp' ? systemTmp : installed[value] ?? (value.startsWith(bin + '/') ? value : fs.realpathSync(value)),
  statSync: value => value.startsWith(bin + '/') ? { isFile: () => true } : fs.statSync(value),
 }
 const execFileSync = (file, args, options) => {
  calls.push({ file, args: [...args], options })
  if (file === '/usr/bin/getconf') return `${darwinTmp}\n`
  if (file === '/usr/bin/ipcs') return 'IPC status\nShared Memory:\nm 1 0x1 --rw------- user staff\nm 2 0x2 --rw------- user staff\n'
  if (file === '/usr/sbin/sysctl') return '2\n'
  if (file === '/bin/ps') {
   if (failure === 'ps') throw Object.assign(Error('spawnSync /bin/ps EPERM'), { code: 'EPERM' })
   const pid = Number(args[args.indexOf('-p') + 1])
   if (args.includes('lstart=')) {
    if (owners.has(pid)) return owners.get(pid)
    throw Object.assign(Error('process absent'), { status: 1 })
   }
   if (pid === shell.pid) return args.includes('ppid=') ? String(shell.parent) : args.includes('comm=') ? '/bin/zsh' : shell.command
   if (pid === owner.pid) return args.includes('ppid=') ? '1' : '/Users/test/Application Support/claude'
   if (!processes.has(pid)) throw Object.assign(Error('process absent'), { status: 1 })
   if (exitingReads > 0) {
    const data = processes.get(pid)
    fs.rmSync(path.join(data, 'postmaster.pid'), { force: true })
    if (--exitingReads === 0) processes.delete(pid)
    return exit === 'arguments' ? '(postgres)' : `${bin}/postgres -D ${data}`
   }
   return foreign ? 'postgres -D /unrelated/database' : `${bin}/postgres -D ${processes.get(pid)}`
  }
  assert.equal(path.dirname(file), bin)
  assert.deepEqual(Object.keys(options.env).sort(), ['HOME', 'LANG', 'LC_ALL', 'PATH', 'TMPDIR'])
  assert.ok([scratch, legacy, templates].some(root => options.cwd.startsWith(root + `/pg${major}-`)))
  assert.equal(options.env.HOME, options.cwd); assert.equal(options.env.TMPDIR, options.cwd)
  const program = path.basename(file)
  if (failure === program) throw failureError ?? Error('simulated executable failure')
  if (program === 'postgres' && args[0] === '--single') { assert.ok(![...processes.values()].includes(args[2]), 'the server is stopped first'); onSingle?.(); return '' }
  if (program === 'postgres') { assert.deepEqual(Array.from(args), ['--version']); return `postgres (PostgreSQL) ${serverMajor}.1` }
  const data = args.includes('-D') ? args[args.indexOf('-D') + 1] : undefined
  if (program === 'initdb') {
   if (onInitdb) onInitdb()
   fs.mkdirSync(data)
   for (const name of ['pg_tblspc', 'pg_twophase']) fs.mkdirSync(path.join(data, name))
   for (const name of ['postgresql.conf', 'pg_hba.conf']) fs.writeFileSync(path.join(data, name), '')
   fs.writeFileSync(path.join(data, 'PG_VERSION'), `${major}\n`)
  }
  if (program === 'pg_ctl' && args.at(-1) === 'start') {
   const port = fs.readFileSync(path.join(data, 'postgresql.conf'), 'utf8').match(/\nport = (\d+)/)[1]
   processes.set(++nextPid, data)
   fs.writeFileSync(path.join(data, 'postmaster.pid'), `${nextPid}\n${data}\n1700000000\n${port}\n`)
  }
  if (program === 'pg_ctl' && args.at(-1) === 'reload' && ownerDiesOnReload) owners.delete(owner.pid)
  return ''
 }
 // A fast shutdown removes the process and its PID file. stopRace: another stop completed first.
 const kill = (pid, signal) => {
  if (signal === 0) {
   if (owners.has(pid) || unreadable) return
   throw Object.assign(Error('kill ESRCH'), { code: 'ESRCH' })
  }
  calls.push({ file: 'kill', args: [signal, pid] })
  const data = processes.get(pid)
  if (!data) throw Object.assign(Error('kill ESRCH'), { code: 'ESRCH' })
  if (exit) {
   exitingReads = 3
   if (exit === 'pid-file') fs.unlinkSync(path.join(data, 'postmaster.pid'))
   return
  }
  processes.delete(pid)
  fs.renameSync(path.join(data, 'postmaster.pid'), path.join(data, 'stopped.pid'))
  if (stopRace) throw Object.assign(Error('kill ESRCH'), { code: 'ESRCH' })
 }
 const module = { exports: {} }
 const mockProcess = { env: { PASEO_AGENT_ID: 'paseo-1', CLAUDE_CODE_SESSION_ID: agent, CODEX_THREAD_ID: 'outer-codex' }, pid: 3212, ppid: shell.pid, cwd: () => '/work/project', argv: [], on: () => {}, kill }
 const mockOs = { ...os, tmpdir: () => shortTmp, userInfo: () => ({ homedir: home }), platform: () => 'darwin' }
 // Port allocation is an OS boundary; fixture PostgreSQL processes are simulated too.
 let nextPort = 24000
 const mockNet = { createServer: () => ({ once() {}, listen(_port, _host, ready) { ready() }, address: () => ({ port: nextPort++ }), close(done) { done() } }) }
 const customRequire = name => name === 'node:net' ? mockNet : name === 'node:fs' ? mockFs : name === 'node:os' ? mockOs : name === 'node:process' ? mockProcess : name === 'node:child_process' ? { execFileSync } : require(name)
 // Model Claude's writable temporary directory for socket checks.
 const mockBuffer = { byteLength: value => longSocket ? 104 : Buffer.byteLength(value.replace(shortTmp, '/private/tmp/claude-501').replace(home, '/Users/test')) }
 // Waits advance the clock without a real delay.
 class MockDate extends Date { static now() { return Date.now() + elapsed } }
 vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'pg-test.cjs'), 'utf8'), { require: customRequire, module, Buffer: mockBuffer, console, setTimeout, Date: MockDate, Atomics: { wait: (_array, _index, _value, milliseconds) => { elapsed += milliseconds } } })
 function moveToLegacy(started) {
  fs.mkdirSync(legacy, { recursive: true })
  const moved = { ...started, path: path.join(legacy, started.id) }
  fs.renameSync(started.path, moved.path)
  const pidFile = path.join(moved.path, 'data/postmaster.pid')
  const lines = fs.readFileSync(pidFile, 'utf8').split('\n')
  lines[1] = path.join(moved.path, 'data')
  fs.writeFileSync(pidFile, lines.join('\n'))
  processes.set(Number(lines[0]), lines[1])
  return moved
 }
 return {
  main: module.exports.main, calls, home, legacy, owner, scratch, get templates() { return templates }, set templates(value) { templates = value }, shortTmp, darwinTmp, moveToLegacy,
  agent, shell, env: mockProcess.env,
  set managed(value) { shell.parent = value ? owner.pid : 1 },
  set unreadable(value) { unreadable = value }, set exit(value) { exit = value },
  set missing(value) { missing = value },
  set failureError(value) { failureError = value },
  set onSingle(value) { onSingle = value },
  set onInitdb(value) { onInitdb = value },
  set ownerAlive(value) { if (value) owners.set(owner.pid, owner.started); else owners.delete(owner.pid) },
  set ownerDiesOnReload(value) { ownerDiesOnReload = value }, set serverMajor(value) { serverMajor = value }, set stopRace(value) { stopRace = value }, set longSocket(value) { longSocket = value }, set failure(value) { failure = value }, set foreign(value) { foreign = value }
 }
}

test('default PG18 fixture lifecycle isolates bootstrap credentials, releases stopped files, and refuses arbitrary commands or foreign processes', async () => {
 const f = fixture()
 for (const args of [[], ['start', '-D', '/elsewhere'], ['start', '--postgres-version'], ['start', '--postgres-version', '17'], ['start', '--postgres-version', '18'], ['start', '--postgres-version', '19'], ['start', '--postgres-version', '18', 'extra'], ['start', '--postgres-version=18'], ['gc', 'extra'], ['psql', '-c', 'select 1'], ['stop', '../existing'], ['status', '/absolute'], ['stop', 'pg18-ABC123', '--postgres-version', '17']]) await assert.rejects(f.main(args), /Usage/)
 assert.equal(f.calls.length, 0)
 const started = await f.main(['start'])
 assert.match(started.id, /^pg18-[A-Za-z0-9]{6}$/)
 assert.equal(started.status, 'running')
 assert.equal(started.profile, 'restricted')
 assert.ok(started.path.startsWith(f.scratch + path.sep))
 assert.match(started.database_url, /^postgresql:\/\/toolkit_test:[a-f0-9]{48}@127\.0\.0\.1:\d+\/toolkit_test$/)
 assert.equal(fs.statSync(started.path).mode & 0o777, 0o700)
 const config = fs.readFileSync(path.join(started.path, 'data/postgresql.conf'), 'utf8')
 assert.match(config, new RegExp(`unix_socket_directories = '${f.shortTmp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/agent-pg-[A-Za-z0-9]{6}'`))
 const record = fs.readFileSync(path.join(started.path, 'pg-test.json'), 'utf8')
 assert.ok(!record.includes(new URL(started.database_url).password))
 assert.deepEqual(JSON.parse(record).owner, f.owner)
 const queries = f.calls.filter(call => path.basename(call.file) === 'psql')
 assert.equal(queries.length, 3)
 assert.match(queries[0].options.input, /^CREATE ROLE toolkit_test LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '[a-f0-9]{48}';\n$/)
 assert.ok(queries.every(call => !call.args.includes('-c') && call.args.includes('-X') && call.args.includes('--no-password')))
 assert.match(queries[2].options.input, /toolkit_admin NOLOGIN/)
 const hba = fs.readFileSync(path.join(started.path, 'data/pg_hba.conf'), 'utf8')
 assert.equal(hba, 'local all all reject\nhost toolkit_test toolkit_test 127.0.0.1/32 scram-sha-256\nhost all all 0.0.0.0/0 reject\nhost all all ::0/0 reject\n')
 assert.equal((await f.main(['status', started.id])).status, 'running')
 fs.writeFileSync(path.join(started.path, 'postgres.log'), 'fixture server log')
 f.foreign = true
 const stops = () => f.calls.filter(call => call.file === 'kill').length
 await assert.rejects(f.main(['stop', started.id]), /outside this test cluster/)
 assert.equal(stops(), 0)
 f.foreign = false
 const pid = Number(fs.readFileSync(path.join(started.path, 'data/postmaster.pid'), 'utf8').split('\n')[0])
 f.stopRace = true
 assert.equal((await f.main(['stop', started.id])).status, 'stopped')
 assert.equal((await f.main(['stop', started.id])).status, 'stopped')
 assert.equal(stops(), 1)
 assert.deepEqual(f.calls.find(call => call.file === 'kill').args, ['SIGINT', pid], 'stop signals the verified PID, not pg_ctl')
 assert.equal(fs.existsSync(path.join(started.path, 'data')), false)
 assert.deepEqual(fs.readdirSync(started.path), ['pg-test.json'])
 assert.equal(fs.existsSync(JSON.parse(record).socket), false)
 fs.renameSync(path.join(started.path, 'pg-test.json'), path.join(started.path, 'saved.json'))
 fs.symlinkSync(path.join(started.path, 'saved.json'), path.join(started.path, 'pg-test.json'))
 await assert.rejects(f.main(['status', started.id]), /regular files/)
})

test('default PG18 admin fixture uses the normal fixture owner without exposing superuser or targeting an existing database', async () => {
 const f = fixture()
 for (const args of [['start-admin', 'existing'], ['start-admin', '--superuser']]) await assert.rejects(f.main(args), /Usage/)
 assert.equal(f.calls.length, 0)
 const restricted = await f.main(['start'])
 const admin = await f.main(['start-admin'])
 assert.notEqual(admin.id, restricted.id)
 assert.equal(admin.profile, 'admin')
 assert.match(admin.database_url, /^postgresql:\/\/toolkit_test:[a-f0-9]{48}@127\.0\.0\.1:\d+\/toolkit_test$/)
 const queries = f.calls.filter(call => path.basename(call.file) === 'psql' && call.options.cwd === admin.path)
 assert.equal(queries.length, 3)
 assert.match(queries[0].options.input, /^CREATE ROLE toolkit_test LOGIN NOSUPERUSER NOCREATEDB CREATEROLE NOREPLICATION BYPASSRLS PASSWORD '[a-f0-9]{48}';\n$/)
 assert.equal(queries[1].options.input, 'CREATE DATABASE toolkit_test OWNER toolkit_test;\n')
 assert.equal(queries[2].options.input, 'ALTER ROLE toolkit_admin NOLOGIN;\n')
 assert.ok(queries.every(call => !call.options.input.includes('maintenance')))
 const hba = fs.readFileSync(path.join(admin.path, 'data/pg_hba.conf'), 'utf8')
 assert.equal(hba, 'local all all reject\nhost all all 127.0.0.1/32 scram-sha-256\nhost all all 0.0.0.0/0 reject\nhost all all ::0/0 reject\n')
 assert.ok(!fs.readFileSync(path.join(admin.path, 'pg-test.json'), 'utf8').includes(new URL(admin.database_url).password))
 assert.equal((await f.main(['stop', admin.id])).status, 'stopped')
 assert.equal((await f.main(['status', restricted.id])).status, 'running')
 await f.main(['stop', restricted.id])
})

test('default PG18 migration fixture permits role creation without BYPASSRLS or access to an existing database', async () => {
 const f = fixture()
 for (const args of [['start-migration', 'existing'], ['start-migration', '--superuser']]) await assert.rejects(f.main(args), /Usage/)
 const started = await f.main(['start-migration'])
 assert.equal(started.profile, 'migration')
 assert.match(started.database_url, /^postgresql:\/\/toolkit_test:[a-f0-9]{48}@127\.0\.0\.1:\d+\/toolkit_test$/)
 const queries = f.calls.filter(call => path.basename(call.file) === 'psql' && call.options.cwd === started.path)
 assert.match(queries[0].options.input, /^CREATE ROLE toolkit_test LOGIN NOSUPERUSER NOCREATEDB CREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '[a-f0-9]{48}';\n$/)
 assert.equal(queries[1].options.input, 'CREATE DATABASE toolkit_test OWNER toolkit_test;\n')
 assert.equal(fs.readFileSync(path.join(started.path, 'data/pg_hba.conf'), 'utf8'), 'local all all reject\nhost all all 127.0.0.1/32 scram-sha-256\nhost all all 0.0.0.0/0 reject\nhost all all ::0/0 reject\n')
 assert.equal((await f.main(['stop', started.id])).status, 'stopped')
})

test('a template copy keeps the prepared data and gets its own port, password, and settings', async () => {
 const f = fixture(), key = 'a'.repeat(32), other = 'b'.repeat(32)
 for (const args of [['start', '--template'], ['start', '--template', '../x'], ['start', '--template', key, '--build-template'], ['start', '--template', key, '--template', other], ['save-template', 'pg18-ABC123'], ['save-template', 'pg18-ABC123', '../x'], ['save-template', '/absolute', key]]) await assert.rejects(f.main(args), /Usage/)
 await assert.rejects(f.main(['start-migration', '--template', key]), error => error.exitCode === 3)
 assert.equal(fs.readdirSync(f.scratch).length, 0, 'a missing template leaves no fixture')

 // The temporary directory is writable in the agent sandbox, so a cluster from there never becomes a template.
 const ordinary = await f.main(['start-migration'])
 await assert.rejects(f.main(['save-template', ordinary.id, key]), /does not exist/)
 assert.equal((await f.main(['status', ordinary.id])).status, 'running')

 const build = await f.main(['start-migration', '--build-template', '--set', 'max_connections=50'])
 assert.equal(path.dirname(build.path), f.templates)
 fs.writeFileSync(path.join(build.path, 'data/table'), 'migrated')
 const saved = await f.main(['save-template', build.id, key])
 assert.equal(path.dirname(saved.path), f.templates)
 assert.deepEqual(fs.readdirSync(build.path), ['pg-test.json'])
 const single = f.calls.filter(call => call.args[0] === '--single')
 assert.ok(single.every(call => call.args.includes('exit_on_error=on')))
 assert.deepEqual(single.map(call => [call.args.at(-1), call.options.input]), [['postgres', 'ALTER ROLE toolkit_test PASSWORD NULL;\nALTER ROLE toolkit_admin LOGIN;\n']])

 await assert.rejects(f.main(['start-admin', '--template', key]), error => error.exitCode === 3, 'a template belongs to one profile')
 const copies = [await f.main(['start-migration', '--template', key]), await f.main(['start-migration', '--template', key])]
 assert.notEqual(copies[0].database_url, copies[1].database_url)
 for (const copy of copies) {
  const data = path.join(copy.path, 'data'), config = fs.readFileSync(path.join(data, 'postgresql.conf'), 'utf8')
  assert.equal(path.dirname(copy.path), f.templates, 'a sandboxed command cannot replace the data folder of a copy')
  assert.equal(fs.readFileSync(path.join(data, 'table'), 'utf8'), 'migrated')
  assert.equal(config.match(/^port = /gm).length, 1)
  assert.doesNotMatch(config, /max_connections/)
  assert.match(fs.readFileSync(path.join(data, 'pg_hba.conf'), 'utf8'), /^local all all reject\nhost all all 127/)
  const queries = f.calls.filter(call => path.basename(call.file) === 'psql' && call.options.cwd === copy.path).map(call => call.options.input)
  assert.deepEqual(queries, [`ALTER ROLE toolkit_test PASSWORD '${new URL(copy.database_url).password}';\n`, 'ALTER ROLE toolkit_admin NOLOGIN;\n'])
 }

 // A second build of the same key ends without an error and keeps the first folder.
 const second = await f.main(['start-migration', '--build-template'])
 assert.equal((await f.main(['save-template', second.id, key])).status, 'already exists')
 assert.equal(fs.readFileSync(path.join(saved.path, 'table'), 'utf8'), 'migrated')

 for (const [entry, message] of [['pg_tblspc/16400', /tablespaces/], ['pg_twophase/0000000000000300', /prepared transactions/]]) {
  const refused = await f.main(['start-migration', '--build-template'])
  fs.writeFileSync(path.join(refused.path, 'data', entry), '')
  await assert.rejects(f.main(['save-template', refused.id, other]), message)
  await assert.rejects(f.main(['save-template', refused.id, other]), /ENOENT/, 'one build is saved only once')
 }
})

test('a build cluster can be stopped from a session with another temporary directory', async () => {
 const f = fixture()
 const build = await f.main(['start', '--build-template'])
 const record = path.join(build.path, 'pg-test.json'), state = JSON.parse(fs.readFileSync(record, 'utf8'))
 const socket = path.join(f.home, 'other-tmp', path.basename(state.socket))
 fs.mkdirSync(path.dirname(socket)); fs.renameSync(state.socket, socket)
 fs.writeFileSync(record, JSON.stringify({ ...state, socket }))
 assert.equal((await f.main(['stop', build.id])).status, 'stopped')
 assert.equal(fs.existsSync(socket), false)

 // A record in the temporary directory is not reliable, so its socket path cannot point next to the templates.
 const ordinary = await f.main(['start'])
 const planted = JSON.parse(fs.readFileSync(path.join(ordinary.path, 'pg-test.json'), 'utf8'))
 const outside = path.join(path.dirname(f.templates), path.basename(planted.socket))
 fs.mkdirSync(outside)
 fs.writeFileSync(path.join(ordinary.path, 'pg-test.json'), JSON.stringify({ ...planted, socket: outside }))
 await assert.rejects(f.main(['stop', ordinary.id]), /outside the fixture roots/)
 assert.equal(fs.existsSync(outside), true)
})

test('a parallel start does not remove a build without an owner while it is saved', async () => {
 const f = fixture()
 f.managed = false
 const build = await f.main(['start', '--build-template'])
 let parallel
 f.onSingle = () => { parallel = f.main(['start']) }
 assert.equal((await f.main(['save-template', build.id, 'a'.repeat(32)])).status, 'saved')
 assert.equal((await parallel).status, 'running')
})

test('templates work when a parent directory is a link', async () => {
 const f = fixture(), key = 'a'.repeat(32)
 fs.mkdirSync(path.join(f.home, 'dotfiles'))
 fs.symlinkSync(path.join(f.home, 'dotfiles'), path.join(f.home, '.local'))
 f.templates = path.join(f.home, 'dotfiles/state/agent-toolkit/pg-templates')
 await f.main(['save-template', (await f.main(['start', '--build-template'])).id, key])
 assert.equal((await f.main(['start', '--template', key])).status, 'running')
})

test('a start removes only templates that nobody used for a day', async () => {
 const f = fixture(), used = 'a'.repeat(32), unused = 'b'.repeat(32)
 const paths = []
 for (const key of [used, unused]) paths.push((await f.main(['save-template', (await f.main(['start', '--build-template'])).id, key])).path)
 const old = new Date(Date.now() - 22 * 60 * 60 * 1000), older = new Date(Date.now() - 25 * 60 * 60 * 1000)
 fs.utimesSync(paths[0], old, old)
 await f.main(['start', '--template', used])
 assert.ok(Date.now() - fs.statSync(paths[0]).mtimeMs < 60_000, 'a use renews the age')
 const late = new Date(Date.now() - 23.5 * 60 * 60 * 1000)
 fs.utimesSync(paths[1], late, late)
 await assert.rejects(f.main(['start', '--template', unused]), error => error.exitCode === 3, 'a start never copies a folder that is close to its removal')
 fs.utimesSync(paths[1], older, older)
 fs.mkdirSync(`${paths[0]}.removed`)
 await f.main(['start'])
 assert.deepEqual(fs.readdirSync(f.templates).filter(name => !name.startsWith('pg18-')), [path.basename(paths[0])])
})

test('PG18 failed setup preserves a controllable incomplete cluster without retrying or deleting it', async () => {
 const f = fixture()
 f.failure = 'psql'
 await assert.rejects(f.main(['start']), /Files retained/)
 const [id] = fs.readdirSync(f.scratch)
 assert.equal((await f.main(['status', id])).status, 'incomplete')
 assert.equal(f.calls.filter(call => path.basename(call.file) === 'initdb').length, 1)
 assert.equal(f.calls.filter(call => path.basename(call.file) === 'psql').length, 1)
 assert.equal((await f.main(['stop', id])).status, 'stopped')
 assert.deepEqual(fs.readdirSync(path.join(f.scratch, id)), ['pg-test.json'])
 f.longSocket = true
 const initialized = f.calls.filter(call => path.basename(call.file) === 'initdb').length
 await assert.rejects(f.main(['start']), /Files retained/)
 assert.equal(f.calls.filter(call => path.basename(call.file) === 'initdb').length, initialized)
})

test('PG18 setup reports bounded initdb diagnostics but never bootstrap SQL or credentials', async () => {
 const initialization = fixture()
 initialization.failure = 'initdb'
 initialization.failureError = Object.assign(Error('command failed with unsafe stdout'), {
  status: 1,
  stderr: '\x1b[31mFATAL: could not create shared memory segment: Operation not permitted\x1b[0m\nDETAIL: Failed system call was shmget(key=123, size=56, 03600).\n' + 'x'.repeat(5000),
  stdout: 'not-for-output',
 })
 await assert.rejects(initialization.main(['start-admin']), error => {
  assert.match(error.message, /Command: initdb; exit status: 1/)
  assert.match(error.message, /could not create shared memory segment: Operation not permitted/)
  assert.match(error.message, /PostgreSQL shared-memory initialization was denied/)
  assert.match(error.message, /native approval path/)
  assert.ok(!error.message.includes('\x1b') && !error.message.includes('not-for-output'))
  assert.ok(error.message.length < 3000)
  return true
 })
 const [id] = fs.readdirSync(initialization.scratch)
 assert.equal((await initialization.main(['stop', id])).status, 'stopped')
 assert.equal(initialization.calls.filter(call => path.basename(call.file) === 'initdb').length, 1)
 assert.ok(fs.existsSync(path.join(initialization.scratch, id, 'pg-test.json')))

 const bootstrap = fixture()
 bootstrap.failure = 'psql'
 bootstrap.failureError = Object.assign(Error('PASSWORD secret-password'), {
  status: null, signal: 'SIGTERM', code: 'ETIMEDOUT', stderr: "CREATE ROLE toolkit_test PASSWORD 'secret-password';", stdout: 'secret-password',
 })
 await assert.rejects(bootstrap.main(['start']), error => {
  assert.match(error.message, /Command: psql; exit status: unavailable; signal: SIGTERM/)
  assert.match(error.message, /ETIMEDOUT/)
  assert.ok(!error.message.includes('secret-password') && !error.message.includes('CREATE ROLE'))
  return true
 })
 await bootstrap.main(['stop', fs.readdirSync(bootstrap.scratch)[0]])
})

test('garbage collection reaps dead-owner fixtures before the next start', async () => {
 const f = fixture()
 const abandoned = await f.main(['start'])
 const abandonedRecord = path.join(abandoned.path, 'pg-test.json')
 const state = JSON.parse(fs.readFileSync(abandonedRecord, 'utf8'))
 state.owner = { pid: 9999, started: 'Mon Sep 28 12:00:00 2026' }
 fs.writeFileSync(abandonedRecord, JSON.stringify(state))
 const partial = path.join(f.scratch, 'pg18-DEF456')
 fs.mkdirSync(path.join(partial, 'data'), { recursive: true })
 fs.writeFileSync(path.join(partial, 'pg-test.json'), JSON.stringify({ ...state, pid: undefined, started: undefined, socket: path.join(f.shortTmp, 'agent-pg-DEF456') }))
 const current = await f.main(['start-admin'])
 assert.equal((await f.main(['status', abandoned.id])).status, 'stopped')
 assert.equal(JSON.parse(fs.readFileSync(path.join(partial, 'pg-test.json'), 'utf8')).owner, undefined)
 assert.equal((await f.main(['status', current.id])).status, 'running')
 f.ownerAlive = false
 const cleanup = await f.main(['gc'])
 assert.deepEqual(Array.from(cleanup.stopped, item => item.id), [current.id])
 assert.equal((await f.main(['status', current.id])).status, 'stopped')
 for (const root of [abandoned.path, partial, current.path]) assert.deepEqual(fs.readdirSync(root), ['pg-test.json'])
 assert.equal(f.calls.filter(call => call.file === 'kill').length, 2)
})

test('a start cleans only its own fixture root, never stops a running ownerless cluster, and removes empty directories after two hours', async () => {
 const f = fixture()
 const owned = record => Object.assign(JSON.parse(fs.readFileSync(path.join(record.path, 'pg-test.json'), 'utf8')), { owner: { ...f.owner, pid: 9999 } })
 const elsewhere = f.moveToLegacy(await f.main(['start']))
 fs.writeFileSync(path.join(elsewhere.path, 'pg-test.json'), JSON.stringify(owned(elsewhere)))
 f.managed = false
 const ownerless = await f.main(['start'])
 const staleEmpty = path.join(f.scratch, 'pg18-EMPTY1'), freshEmpty = path.join(f.scratch, 'pg18-EMPTY2')
 for (const directory of [staleEmpty, freshEmpty]) fs.mkdirSync(directory)
 const stale = new Date(Date.now() - 3 * 60 * 60 * 1000)
 fs.utimesSync(staleEmpty, stale, stale)
 const next = await f.main(['start'])
 assert.equal((await f.main(['status', elsewhere.id])).status, 'running', 'a dead owner in another root waits for a human gc')
 assert.equal((await f.main(['status', ownerless.id])).status, 'running', 'an old ownerless cluster waits for a human gc')
 assert.equal(fs.existsSync(staleEmpty), false)
 assert.equal(fs.existsSync(freshEmpty), true)
 // The simulated postmasters started in 2023, so a human gc reclaims the ownerless clusters too.
 const summary = await f.main(['gc'])
 assert.deepEqual(Array.from(summary.stopped, item => item.id).sort(), [elsewhere.id, ownerless.id, next.id].sort())
})

test('a fixture stops itself when its managed session exits during startup', async () => {
 const f = fixture()
 f.ownerDiesOnReload = true
 await assert.rejects(f.main(['start']), /failed during owner process check/)
 const [id] = fs.readdirSync(f.scratch)
 assert.equal((await f.main(['status', id])).status, 'stopped')
 assert.equal(JSON.parse(fs.readFileSync(path.join(f.scratch, id, 'pg-test.json'), 'utf8')).owner, undefined)
})

// Observed on macOS: ps printed "(postgres)" for a postmaster between its last action and the end of its exit.
test('stop waits for a postmaster that is still exiting', async () => {
 for (const exit of ['arguments', 'pid-file']) {
  const f = fixture()
  const started = await f.main(['start'])
  f.exit = exit
  assert.equal((await f.main(['stop', started.id])).status, 'stopped', exit)
  assert.deepEqual(fs.readdirSync(started.path), ['pg-test.json'])
 }
})

test('a declared owner replaces the agent process, and its end makes the fixture reclaimable', async () => {
 const f = fixture()
 for (const invalid of ['1', '-5', 'vitest', '4321']) {
  f.env.PG_TEST_OWNER_PID = invalid
  await assert.rejects(f.main(['start']), /PG_TEST_OWNER_PID must be|4321 is not running/)
 }
 f.managed = false
 f.env.PG_TEST_OWNER_PID = String(f.owner.pid)
 const harness = await f.main(['start-admin'])
 delete f.env.PG_TEST_OWNER_PID
 const ownerless = await f.main(['start'])
 f.ownerAlive = false
 // ps finds no owner, but the process still exists, so its state is unknown.
 f.unreadable = true
 await f.main(['start'])
 assert.equal((await f.main(['status', harness.id])).status, 'running')
 f.unreadable = false
 await f.main(['start'])
 assert.equal((await f.main(['status', harness.id])).status, 'stopped')
 assert.equal((await f.main(['status', ownerless.id])).status, 'running')
})

test('list reports the owner, origin, and liveness of each fixture without changing it', async () => {
 const f = fixture()
 f.shell.command = 'node /work/vitest.mjs run --url postgres://me:hunter2@db/x --secret-key hunter3'
 const owned = await f.main(['start-admin'])
 f.managed = false
 const ownerless = await f.main(['start'])
 await f.main(['stop', (await f.main(['start'])).id])
 f.ownerAlive = false
 const before = f.calls.length
 const { fixtures } = await f.main(['list'])
 assert.ok(f.calls.slice(before).every(call => ['/bin/ps', '/usr/bin/getconf'].includes(call.file)))
 assert.deepEqual(Array.from(fixtures, item => [item.id, item.status, item.owner.state]).sort(), [[owned.id, 'running', 'dead'], [ownerless.id, 'running', 'unknown']].sort())
 const item = fixtures.find(item => item.id === owned.id)
 assert.deepEqual([item.owner.pid, item.owner.agent, item.owner.paseo_agent, item.cwd, item.profile, item.port], [f.owner.pid, f.agent, 'paseo-1', '/work/project', 'admin', Number(new URL(owned.database_url).port)])
 assert.equal(item.started, '2023-11-14T22:13:20.000Z')
 assert.ok(item.age_seconds > 0)
 assert.equal(item.started_by.command, 'node /work/vitest.mjs')
 const text = await f.main(['list', '--text'])
 assert.match(text, new RegExp(`${owned.id} +running +dead +${f.owner.pid} +${f.agent} `))
 assert.equal(text.split('\n').length, 3)
 await assert.rejects(f.main(['list', '--all']), /Usage/)
 // Records are writable by agents. One bad record must not hide the others or claim a live owner.
 const record = path.join(ownerless.path, 'pg-test.json')
 fs.writeFileSync(record, JSON.stringify({ ...JSON.parse(fs.readFileSync(record, 'utf8')), profile: { toString: 1, valueOf: 1 }, owner: { state: 'alive' } }))
 assert.match(await f.main(['list', '--text']), new RegExp(`${ownerless.id} +unknown +unknown`))
})

test('server settings default to 256 locks per transaction and accept only allowed names and plain values', async () => {
 const f = fixture()
 for (const [args, message] of [[['--set'], /Usage/], [['--set', "work_mem=1' x"], /Usage/], [['--set', 'work_mem=1\nport=1'], /Usage/], [['--set', 'archive_command=touch'], /not allowed/], [['--set', 'shared_preload_libraries=x'], /not allowed/], [['--set', 'log_statement=all'], /not allowed/], [['--set', 'listen_addresses=0.0.0.0'], /not allowed/]]) await assert.rejects(f.main(['start', ...args]), message)
 assert.equal(f.calls.length, 0)
 const started = await f.main(['start', '--set', 'max_connections=200', '--set', 'max_locks_per_transaction=512'])
 assert.match(fs.readFileSync(path.join(started.path, 'data/postgresql.conf'), 'utf8'), /\nmax_locks_per_transaction = 256\nmax_connections = '200'\nmax_locks_per_transaction = '512'\n$/)
})

test('a start without a free shared memory ID reports the usage and points to pg-test list', async () => {
 const f = fixture()
 f.failure = 'initdb'
 f.failureError = Object.assign(Error('failed'), { status: 1, stderr: 'FATAL:  could not create shared memory segment: No space left on device\n' })
 await assert.rejects(f.main(['start']), /no free shared memory ID \(2 of 2 in use\).*pg-test list/)
})

test('an owner recorded in local time by an older version is dead only when its process is gone', async () => {
 const f = fixture()
 const started = await f.main(['start'])
 const record = path.join(started.path, 'pg-test.json')
 const state = JSON.parse(fs.readFileSync(record, 'utf8'))
 state.owner = { session: f.agent, pid: f.owner.pid, started: 'Tue Sep 29 14:00:00 2026' }
 fs.writeFileSync(record, JSON.stringify(state))
 await f.main(['start'])
 assert.equal((await f.main(['status', started.id])).status, 'running')
 f.managed = false
 f.ownerAlive = false
 await f.main(['start'])
 assert.equal((await f.main(['status', started.id])).status, 'stopped')
})

test('denied process inspection asks for native approval without bypass advice', async () => {
 const f = fixture()
 f.failure = 'ps'
 await assert.rejects(f.main(['start']), /native permission approval/)
})

test('fixtures outside agent sessions have no owner', async () => {
 const f = fixture()
 f.managed = false
 const started = await f.main(['start'])
 const state = JSON.parse(fs.readFileSync(path.join(started.path, 'pg-test.json'), 'utf8'))
 assert.equal(state.owner, undefined)
 assert.equal((await f.main(['stop', started.id])).status, 'stopped')
})

test('garbage collection stops dead-owner and old ownerless clusters but keeps live and fresh clusters', async () => {
 const f = fixture()
 const dead = await f.main(['start'])
 const oldOwnerless = f.moveToLegacy(await f.main(['start']))
 const live = await f.main(['start'])
 const freshOwnerless = await f.main(['start'])
 const rewrite = (started, owner, startedAt) => {
  const record = path.join(started.path, 'pg-test.json')
  const state = JSON.parse(fs.readFileSync(record, 'utf8'))
  state.owner = owner
  if (startedAt) {
   state.started = String(startedAt)
   const pidFile = path.join(started.path, 'data/postmaster.pid')
   const lines = fs.readFileSync(pidFile, 'utf8').split('\n')
   lines[2] = state.started
   fs.writeFileSync(pidFile, lines.join('\n'))
  }
  fs.writeFileSync(record, JSON.stringify(state))
 }
 rewrite(dead, { ...f.owner, pid: 9999 })
 rewrite(oldOwnerless, undefined)
 rewrite(freshOwnerless, undefined, Math.floor(Date.now() / 1000))
 const summary = await f.main(['gc'])
 assert.deepEqual(Array.from(summary.stopped, item => item.id).sort(), [dead.id, oldOwnerless.id].sort())
 for (const root of [oldOwnerless.path, dead.path]) assert.deepEqual(fs.readdirSync(root), ['pg-test.json'])
 assert.equal((await f.main(['status', oldOwnerless.id])).status, 'stopped')
 assert.equal((await f.main(['status', dead.id])).status, 'stopped')
 assert.equal((await f.main(['status', live.id])).status, 'running')
 assert.equal((await f.main(['status', freshOwnerless.id])).status, 'running')
})

test('garbage collection deletes only stopped fixtures with records older than three days', async () => {
 const f = fixture()
 const old = await f.main(['start'])
 const missingSocket = await f.main(['start'])
 const fresh = await f.main(['start'])
 const owned = await f.main(['start'])
 for (const started of [old, missingSocket, fresh, owned]) await f.main(['stop', started.id])
 const ownedRecord = path.join(owned.path, 'pg-test.json')
 const ownedState = JSON.parse(fs.readFileSync(ownedRecord, 'utf8'))
 ownedState.owner = f.owner
 fs.writeFileSync(ownedRecord, JSON.stringify(ownedState))
 const oldSocket = path.join(f.shortTmp, `agent-pg-${old.id.slice(5)}`)
 const missingRecord = path.join(missingSocket.path, 'pg-test.json')
 const missingState = JSON.parse(fs.readFileSync(missingRecord, 'utf8'))
 assert.equal(fs.existsSync(missingState.socket), false)
 missingState.socket = path.join(f.home, 'vanished-tmp', path.basename(missingState.socket))
 fs.writeFileSync(missingRecord, JSON.stringify(missingState))
 const then = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000)
 for (const record of [path.join(old.path, 'pg-test.json'), missingRecord, ownedRecord]) fs.utimesSync(record, then, then)
 const summary = await f.main(['gc'])
 assert.deepEqual(Array.from(summary.deleted, item => item.id).sort(), [old.id, missingSocket.id].sort())
 assert.equal(fs.existsSync(old.path), false)
 assert.equal(fs.existsSync(oldSocket), false)
 assert.equal(fs.existsSync(missingSocket.path), false)
 assert.equal(fs.existsSync(fresh.path), true)
 assert.equal(fs.existsSync(owned.path), true)
})

test('garbage collection preserves and reports an invalid record without aborting', async () => {
 const f = fixture()
 const invalid = await f.main(['start'])
 const reclaimable = await f.main(['start'])
 const record = path.join(reclaimable.path, 'pg-test.json')
 const state = JSON.parse(fs.readFileSync(record, 'utf8'))
 state.owner = { ...f.owner, pid: 9999 }
 fs.writeFileSync(record, JSON.stringify(state))
 fs.writeFileSync(path.join(invalid.path, 'pg-test.json'), '{')
 const summary = await f.main(['gc'])
 assert.equal(summary.preserved.some(item => item.id === invalid.id), true)
 assert.equal(summary.stopped.some(item => item.id === reclaimable.id), true)
 assert.equal(fs.existsSync(invalid.path), true)
})

test('PG18 default refuses a missing installation or wrong binary without falling back to PG17', async () => {
 const missing = fixture('18')
 missing.missing = true
 await assert.rejects(missing.main(['start-admin']), /Expected exactly one existing Homebrew PostgreSQL 18 installation/)
 assert.equal(missing.calls.every(call => call.file === '/usr/bin/getconf'), true)
 const wrong = fixture('18')
 wrong.serverMajor = '17'
 await assert.rejects(wrong.main(['start-admin']), /failed during PostgreSQL version check/)
 assert.deepEqual(wrong.calls.filter(call => !['/usr/bin/getconf', '/bin/ps'].includes(call.file)).map(call => path.basename(call.file)), ['postgres'])
})

test('PG18 lifecycle binds the resource ID to both the binary record and cluster version', async () => {
 const f = fixture('18')
 const started = await f.main(['start-admin'])
 const recordPath = path.join(started.path, 'pg-test.json')
 const original = fs.readFileSync(recordPath, 'utf8')
 const record = JSON.parse(original)
 record.bin = '/opt/homebrew/Cellar/postgresql@17/17.6/bin'
 fs.writeFileSync(recordPath, JSON.stringify(record))
 await assert.rejects(f.main(['stop', started.id]), /Invalid or changed test database record/)
 fs.writeFileSync(recordPath, original)
 const versionPath = path.join(started.path, 'data/PG_VERSION')
 fs.writeFileSync(versionPath, '17\n')
 await assert.rejects(f.main(['status', started.id]), /Not a PostgreSQL 18 test cluster/)
 await assert.rejects(f.main(['stop', started.id]), /Not a PostgreSQL 18 test cluster/)
 assert.equal(f.calls.filter(call => call.file === 'kill').length, 0)
 fs.writeFileSync(versionPath, '18\n')
 assert.equal((await f.main(['stop', started.id])).status, 'stopped')
})

// These cases protect the destructive cleanup boundary, not private helper details.
test('cleanup preserves foreign sockets, symlink paths, and ambiguous live postmasters', async () => {
 for (const unsafe of ['socket', 'data', 'log', 'missing-pid']) {
  const f = fixture()
  const started = await f.main(['start'])
  const recordPath = path.join(started.path, 'pg-test.json')
  const state = JSON.parse(fs.readFileSync(recordPath, 'utf8'))
  const foreign = path.join(f.home, 'keep-me')
  fs.mkdirSync(foreign)
  fs.writeFileSync(path.join(foreign, 'important'), 'unrelated')
  if (unsafe === 'socket') {
   state.socket = foreign
   fs.writeFileSync(recordPath, JSON.stringify(state))
  } else if (unsafe === 'data') {
   fs.renameSync(path.join(started.path, 'data'), path.join(started.path, 'saved-data'))
   fs.symlinkSync(foreign, path.join(started.path, 'data'))
  } else if (unsafe === 'log') {
   fs.symlinkSync(path.join(foreign, 'important'), path.join(started.path, 'postgres.log'))
  } else {
   fs.unlinkSync(path.join(started.path, 'data/postmaster.pid'))
  }
  await assert.rejects(f.main(['stop', started.id]), /outside the fixture roots|without symlinks|regular files|still exists without its PID file/)
  const summary = await f.main(['gc'])
  // GC also refuses ambiguous stopped paths once their owner exits.
  if (unsafe === 'socket' || unsafe === 'log') {
   f.ownerAlive = false
   assert.equal((await f.main(['gc'])).preserved.some(item => item.id === started.id), true)
  } else assert.equal(summary.preserved.some(item => item.id === started.id), true)
  assert.equal(fs.readFileSync(path.join(foreign, 'important'), 'utf8'), 'unrelated')
  assert.equal(fs.existsSync(path.join(started.path, 'data')), true)
 }
})

test('overlapping garbage collection preserves a fresh ownerless startup and releases abandoned setup files later', async () => {
 const f = fixture()
 f.managed = false
 let overlappingCollection
 f.onInitdb = () => { overlappingCollection = f.main(['gc']) }
 const started = await f.main(['start'])
 const summary = await overlappingCollection
 assert.equal(summary.preserved.length, 0)
 assert.equal((await f.main(['status', started.id])).status, 'running')
 await f.main(['stop', started.id])

 const root = path.join(f.scratch, 'pg18-DEF456')
 const socket = path.join(f.shortTmp, 'agent-pg-DEF456')
 const state = JSON.parse(fs.readFileSync(path.join(started.path, 'pg-test.json'), 'utf8'))
 state.socket = socket
 fs.mkdirSync(path.join(root, 'data'), { recursive: true })
 fs.mkdirSync(socket)
 const record = path.join(root, 'pg-test.json')
 fs.writeFileSync(record, JSON.stringify(state))
 await f.main(['gc'])
 assert.equal(fs.existsSync(path.join(root, 'data')), true)
 assert.equal(fs.existsSync(socket), true)
 const stale = new Date(Date.now() - 3 * 60 * 60 * 1000)
 fs.utimesSync(record, stale, stale)
 await f.main(['gc'])
 assert.deepEqual(fs.readdirSync(root), ['pg-test.json'])
 assert.equal(fs.existsSync(socket), false)
})

test('agents cannot request garbage collection from a noninteractive terminal', t => {
 const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-test-gc-'))
 t.after(() => fs.rmSync(home, { recursive: true, force: true }))
 const result = require('node:child_process').spawnSync(process.execPath, [path.join(__dirname, 'pg-test.cjs'), 'gc'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home, TMPDIR: home } })
 assert.equal(result.status, 1)
 assert.match(result.stderr, /only from a human terminal.*pg-test stop <id>/)
 assert.deepEqual(fs.readdirSync(home), [])
})
