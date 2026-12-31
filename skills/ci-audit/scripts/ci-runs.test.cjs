const test = require('node:test')
const assert = require('node:assert/strict')
const { analyze, fetchJobs, fetchRuns, part } = require('./ci-runs.cjs')

const at = seconds => new Date(Date.UTC(2026, 0, 1) + seconds * 1000).toISOString()
const run = (id, conclusion, extra) => ({ id, conclusion, status: 'completed', run_attempt: 1, created_at: at(0), head_sha: `sha${id}`, ...extra })
const job = (run_id, conclusion, minutes, extra) => ({
  run_id, conclusion, status: 'completed', run_attempt: 1, name: 'Tests', labels: ['linux-2'], runner_name: 'r1',
  created_at: at(0), started_at: at(10), completed_at: at(10 + minutes * 60), steps: [], ...extra,
})

test('a window above the 1,000 result limit of GitHub returns each run once', async () => {
  const all = Array.from({ length: 2300 }, (_, i) => ({ id: i, ms: Date.UTC(2026, 0, 1) + i * 60_000 }))
  const api = async url => {
    const query = new URLSearchParams(url.split('?')[1])
    const [from, to] = query.get('created').split('..').map(Date.parse)
    const hits = all.filter(item => item.ms >= from && item.ms <= to)
    const start = (query.get('page') - 1) * 100
    return { total_count: hits.length, workflow_runs: hits.slice(0, 1000).slice(start, start + 100) }
  }
  const runs = await fetchRuns(api, 'runs', Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 3))
  assert.deepEqual(runs.map(item => item.id).sort((a, b) => a - b), all.map(item => item.id))
})

test('more than 1,000 runs in two adjacent seconds are split into the two seconds', async () => {
  const start = Date.UTC(2026, 0, 1)
  const api = async url => {
    const [from, to] = new URLSearchParams(url.split('?')[1]).get('created').split('..').map(Date.parse)
    if (from !== to) return { total_count: 1001, workflow_runs: [] }
    return { total_count: 1, workflow_runs: [{ id: from }] }
  }
  assert.deepEqual((await fetchRuns(api, 'runs', start, start + 1000)).map(item => item.id), [start, start + 1000])
})

test('a short page stops the report instead of giving a low count', async () => {
  const api = async () => ({ total_count: 5, workflow_runs: [{ id: 1 }] })
  await assert.rejects(fetchRuns(api, 'runs', Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 2)), /Got 1 of 5/)
  await assert.rejects(fetchJobs(async () => ({ total_count: 2, jobs: [{ id: 1 }] }), 'o/r', 7), /Got 1 of 2 jobs/)
})

test('fast failures and skipped tests do not lower the time of passed full runs', () => {
  const result = analyze(
    [run(1, 'success'), run(2, 'failure'), run(3, 'success')],
    [job(1, 'success', 30), job(2, 'failure', 1), job(3, 'success', 1, { name: 'Docs' }), job(3, 'skipped', 0)],
  )
  const tests = result.shapes.find(shape => shape.shape === 'Tests')
  assert.deepEqual(tests.passed, { n: 1, p50: 1810, p95: 1810 })
  assert.equal(tests.failed.n, 1)
  assert.deepEqual(result.minutes, [{ label: 'linux-2', jobs: 3, all: 32, inFailedRuns: 1, inCancelledRuns: 0 }])
})

test('runs with another number of shards are not compared with each other', () => {
  const shards = (id, count, minutes) => Array.from({ length: count }, (_, i) => job(id, 'success', minutes, { name: `Tests ${i + 1}/${count}` }))
  const result = analyze([run(1, 'success'), run(2, 'success')], [...shards(1, 4, 30), ...shards(2, 6, 20)])
  assert.deepEqual(result.shapes.map(shape => [shape.jobs, shape.passed.n, shape.passed.p50]), [[4, 1, 1810], [6, 1, 1210]])
})

test('a failed first attempt stays visible after a green rerun', () => {
  const result = analyze(
    [run(1, 'success', { run_attempt: 2 })],
    [job(1, 'failure', 5), job(1, 'success', 5, { run_attempt: 2, created_at: at(1000), started_at: at(1010), completed_at: at(1310) })],
  )
  assert.equal(result.passedAfterRerun, 1)
  assert.deepEqual(Object.fromEntries(result.attempts), { failure: 1, success: 1 })
  assert.equal(result.jobs[0].failed, 1)
})

test('a job that no machine takes is reported with its full wait and no runner minutes', () => {
  const result = analyze(
    [run(1, 'cancelled'), run(2, 'success')],
    [job(1, 'cancelled', 0, { name: 'Seed', labels: ['missing-2'], runner_name: '', completed_at: at(86400) }), job(2, 'success', 1)],
  )
  assert.deepEqual(result.noRunner, [{ job: 'Seed [missing-2]', n: 1, waitP50: 86400, waitMax: 86400, labelWorksElsewhere: false }])
  assert.deepEqual(result.minutes.map(item => item.label), ['linux-2'])
})

test('matrix jobs with one name and no runner each count', () => {
  const seed = job(1, 'cancelled', 0, { name: 'Seed', labels: ['missing-2'], runner_name: '', completed_at: at(86400) })
  assert.equal(analyze([run(1, 'cancelled')], [seed, { ...seed }, { ...seed }]).noRunner[0].n, 3)
  assert.equal(analyze([run(1, 'cancelled', { run_attempt: 2 })], [seed, { ...seed, run_attempt: 2 }]).noRunner[0].n, 2)
})

test('a rerun of failed jobs counts the copied jobs once and keeps the cost of the failed attempt', () => {
  const lint = { name: 'Lint', started_at: at(20), completed_at: at(20 + 120) }
  const result = analyze(
    [run(1, 'success', { run_attempt: 2 })],
    [
      job(1, 'success', 2, lint), job(1, 'timed_out', 5),
      job(1, 'success', 2, { ...lint, run_attempt: 2, created_at: at(1000) }),
      job(1, 'success', 4, { run_attempt: 2, created_at: at(1000), started_at: at(1010), completed_at: at(1250) }),
    ],
  )
  assert.deepEqual(result.minutes, [{ label: 'linux-2', jobs: 3, all: 11, inFailedRuns: 7, inCancelledRuns: 0 }])
  assert.deepEqual(Object.fromEntries(result.attempts), { failure: 1, success: 1 })
})

test('a green run that was started again keeps its first success, and an unfinished run is left out', () => {
  const result = analyze(
    [run(1, 'success', { run_attempt: 2 }), run(2, null, { status: 'in_progress' })],
    [job(1, 'success', 3), job(1, 'success', 3, { run_attempt: 2, started_at: at(1010), completed_at: at(1190) }), job(2, 'success', 1)],
  )
  assert.deepEqual(result.attempts, [['success', 2]])
  assert.equal(result.passedAfterRerun, 0)
  assert.equal(result.unfinished, 1)
  assert.equal(result.minutes[0].jobs, 2)
})

test('the usual names of setup steps count as setup', () => {
  for (const name of ['Set up job', 'Setup Node.js', 'Run actions/setup-node@v6', 'Install dependencies']) assert.equal(part(name), 'setup', name)
  assert.equal(part('Restore pnpm cache'), 'cache')
  assert.equal(part('Run unit tests'), 'test')
})
