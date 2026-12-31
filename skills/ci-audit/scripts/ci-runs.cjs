#!/usr/bin/env node
// Read-only GitHub Actions timing report. It sends only GET requests, through the `gh` login of the user.
const { execFile } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const usage = `Usage: node ci-runs.cjs --repo <owner/name> --from <YYYY-MM-DD> --to <YYYY-MM-DD> [--workflow <name or file>] [--out <dir>]
Without --workflow: counts the runs of each workflow. With --workflow: also reads each job and step.
--out keeps the raw runs and jobs as JSON.`

const request = url => new Promise((resolve, reject) => {
  execFile('gh', ['api', '--method', 'GET', url], { maxBuffer: 1 << 28 }, (error, stdout, stderr) => {
    if (error) reject(new Error(`${url}: ${stderr.trim() || error.message}`))
    else {
      try {
        resolve(JSON.parse(stdout))
      } catch {
        reject(new Error(`${url}: the reply is not JSON: ${stdout.slice(0, 200)}`))
      }
    }
  })
})

// All requests share these slots, because GitHub refuses more than 100 at the same time.
let free = 16
const waiting = []
async function limited(url) {
  if (free) free--
  else await new Promise(resolve => waiting.push(resolve))
  try {
    return await request(url)
  } finally {
    if (waiting.length) waiting.shift()()
    else free++
  }
}

// A refused burst (secondary limit) ends after about a minute. The hourly limit does not, so it fails at once.
async function get(url) {
  for (let left = 3; ; left--) {
    try {
      return await limited(url)
    } catch (error) {
      if (/API rate limit exceeded/i.test(error.message)) throw new Error(`${error.message}\nThe hourly limit is used up. "gh api rate_limit" shows the reset time.`)
      if (!left || !/secondary rate limit|HTTP 429/i.test(error.message)) throw error
      await new Promise(resolve => setTimeout(resolve, 60_000))
    }
  }
}

async function pool(items, size, work) {
  const results = []
  let next = 0
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await work(items[index])
    }
  }))
  return results
}

const range = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i)

// GitHub returns at most 1,000 runs for one filtered search and gives no error, so split the window until each part fits.
async function fetchRuns(api, base, from, to) {
  const iso = ms => new Date(ms).toISOString().slice(0, 19) + 'Z'
  const url = page => `${base}?per_page=100&page=${page}&created=${iso(from)}..${iso(to)}`
  const first = await api(url(1))
  if (first.total_count > 1000) {
    const middle = Math.floor((from + to) / 2000) * 1000
    if (to - from < 1000) throw new Error(`More than 1,000 runs in one second at ${iso(from)}`)
    return (await Promise.all([fetchRuns(api, base, from, middle), fetchRuns(api, base, middle + 1000, to)])).flat()
  }
  const rest = await pool(range(2, Math.ceil(first.total_count / 100)), 6, page => api(url(page)))
  const runs = [first, ...rest].flatMap(page => page.workflow_runs)
  if (new Set(runs.map(run => run.id)).size !== first.total_count) {
    throw new Error(`Got ${runs.length} of ${first.total_count} runs for ${iso(from)}..${iso(to)}`)
  }
  return runs
}

// filter=all returns the jobs of each attempt. The default hides the jobs of earlier attempts.
async function fetchJobs(api, repo, id) {
  const url = page => `repos/${repo}/actions/runs/${id}/jobs?filter=all&per_page=100&page=${page}`
  const first = await api(url(1))
  const rest = await pool(range(2, Math.ceil(first.total_count / 100)), 6, page => api(url(page)))
  const jobs = [first, ...rest].flatMap(page => page.jobs)
  if (new Set(jobs.map(job => job.id)).size !== first.total_count) throw new Error(`Got ${jobs.length} of ${first.total_count} jobs for run ${id}`)
  return jobs
}

const seconds = (from, to) => Math.max(0, (Date.parse(to) - Date.parse(from)) / 1000)
const percentile = (values, p) => values.length ? [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1] : null
const tally = (items, key) => {
  const counts = new Map()
  for (const item of items) counts.set(key(item), (counts.get(key(item)) || 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])
}
const group = (items, key) => {
  const groups = new Map()
  for (const item of items) {
    const k = key(item)
    if (groups.has(k)) groups.get(k).push(item)
    else groups.set(k, [item])
  }
  return groups
}

const PARTS = ['setup', 'cache', 'build', 'test', 'other']
// shortcut: step names decide the part, read the largest `other` steps when that part is large
function part(step) {
  if (/cache/i.test(step)) return 'cache'
  if (/^(initialize|stop containers|complete|post )|checkout|\bset ?up\b|\binstall\b|\bprepare\b/i.test(step)) return 'setup'
  if (/test|vitest|jest|playwright|e2e|integration|shard/i.test(step)) return 'test'
  if (/build|compile|typecheck|tsc/i.test(step)) return 'build'
  return 'other'
}

const failed = conclusion => ['failure', 'timed_out', 'startup_failure'].includes(conclusion)

function analyze(allRuns, allJobs) {
  const runs = allRuns.filter(run => run.status === 'completed')
  const byId = new Map(runs.map(run => [run.id, run]))
  // "Re-run failed jobs" copies the other jobs into the new attempt, with a new ID but the old start and runner.
  const seen = new Map()
  const jobs = allJobs.filter(job => byId.has(job.run_id)).sort((a, b) => a.run_attempt - b.run_attempt).filter(job => {
    if (!job.runner_name) return true
    const key = [job.run_id, job.name, job.started_at, job.runner_name].join('\0')
    if (!seen.has(key)) seen.set(key, job.run_attempt)
    return seen.get(key) === job.run_attempt
  })
  const result = { runs: runs.length, unfinished: allRuns.length - runs.length, conclusions: tally(runs, run => run.conclusion) }
  result.rerun = runs.filter(run => run.run_attempt > 1).length
  const real = jobs.filter(job => job.conclusion !== 'skipped' && job.status === 'completed')
  const assigned = real.filter(job => job.runner_name)

  // One entry for each attempt. The set of jobs that ran is its shape, so a run that skips the tests never mixes with a full run.
  const outcomes = new Map()
  const attempts = [...group(real, job => `${job.run_id}/${job.run_attempt}`).values()].map(list => {
    const run = byId.get(list[0].run_id)
    const last = list[0].run_attempt === run.run_attempt
    const outcome = (last ? failed(run.conclusion) : list.some(job => failed(job.conclusion))) ? 'failure'
      : last ? run.conclusion : list.every(job => job.conclusion === 'success') ? 'success' : 'cancelled'
    outcomes.set(`${run.id}/${list[0].run_attempt}`, outcome)
    const start = list[0].run_attempt === 1 ? run.created_at : list.map(job => job.created_at).sort()[0]
    const wall = seconds(start, list.map(job => job.completed_at).sort().at(-1))
    const shape = [...new Set(list.map(job => job.name.replace(/\d+/g, '#')))].sort().join(' + ')
    return { outcome, wall, shape, jobs: list.length, first: list[0].run_attempt === 1 }
  })
  const wall = list => ({ n: list.length, p50: percentile(list.map(a => a.wall), 0.5), p95: percentile(list.map(a => a.wall), 0.95) })
  result.passedAfterRerun = runs.filter(run => run.conclusion === 'success' &&
    range(1, run.run_attempt - 1).some(attempt => outcomes.get(`${run.id}/${attempt}`) === 'failure')).length
  result.attempts = tally(attempts, a => a.outcome)
  // The number of jobs is part of the key, because the names hide a change from 4 to 6 shards.
  result.shapes = [...group(attempts, a => `${a.jobs} ${a.shape}`).values()].map(list => ({
    shape: list[0].shape, jobs: list[0].jobs,
    passed: wall(list.filter(a => a.outcome === 'success' && a.first)),
    failed: wall(list.filter(a => a.outcome === 'failure')),
    cancelled: list.filter(a => a.outcome === 'cancelled').length,
  })).sort((a, b) => (b.passed.p50 || 0) * b.passed.n - (a.passed.p50 || 0) * a.passed.n)

  result.jobs = [...group(assigned, job => job.name)].map(([name, list]) => {
    const passed = list.filter(job => job.conclusion === 'success')
    const row = { name, passed: passed.length, failed: list.filter(job => failed(job.conclusion)).length, minutes: 0 }
    row.cancelled = list.length - row.passed - row.failed
    row.minutes = list.reduce((sum, job) => sum + Math.ceil(seconds(job.started_at, job.completed_at) / 60), 0)
    const add = (key, values) => { row[key] = [percentile(values, 0.5), percentile(values, 0.95)] }
    add('wait', passed.map(job => seconds(job.created_at, job.started_at)))
    add('total', passed.map(job => seconds(job.started_at, job.completed_at)))
    for (const key of PARTS) {
      add(key, passed.map(job => (job.steps || []).filter(step => step.started_at && step.completed_at && part(step.name) === key)
        .reduce((sum, step) => sum + seconds(step.started_at, step.completed_at), 0)))
    }
    return row
  }).sort((a, b) => b.minutes - a.minutes)

  result.failedSteps = tally(assigned.filter(job => failed(job.conclusion)), job =>
    `${job.name.replace(/\d+/g, '#')} > ${(job.steps || []).find(step => step.conclusion === 'failure')?.name || `no failed step (${job.conclusion})`}`)
  result.minutes = [...group(assigned, job => job.labels.join(','))].map(([label, list]) => {
    const cost = part => part.reduce((sum, job) => sum + Math.ceil(seconds(job.started_at, job.completed_at) / 60), 0)
    const outcome = name => cost(list.filter(job => outcomes.get(`${job.run_id}/${job.run_attempt}`) === name))
    return { label, jobs: list.length, all: cost(list), inFailedRuns: outcome('failure'), inCancelledRuns: outcome('cancelled') }
  })
  const lost = group(real.filter(job => !job.runner_name), job => `${job.name} [${job.labels.join(',')}]`)
  // A wait below five minutes is a run that a newer push replaced.
  result.noRunner = [...lost].map(([job, list]) => {
    const waits = list.map(item => seconds(item.created_at, item.completed_at))
    const label = list[0].labels.join(',')
    return { job, n: list.length, waitP50: percentile(waits, 0.5), waitMax: Math.max(...waits), labelWorksElsewhere: assigned.some(item => item.labels.join(',') === label) }
  }).filter(item => item.waitMax >= 300)
  const ran = runs.filter(run => run.conclusion !== 'skipped')
  result.sameCommit = [...group(ran, run => run.head_sha).values()].filter(list => list.length > 1).length
  return result
}

const time = s => s === null || s === undefined ? '-' : s < 60 ? `${Math.round(s)}s` : s < 7200 ? `${(s / 60).toFixed(1)}m` : `${(s / 3600).toFixed(1)}h`
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map(row => `| ${row.join(' | ')} |`).join('\n')
const list = pairs => pairs.map(([name, n]) => `${name} ${n}`).join(', ')

function render(r) {
  const pair = values => values.map(time).join(' / ')
  return [
    `Runs: ${r.runs} (${list(r.conclusions)}). Still running and left out: ${r.unfinished}. Rerun: ${r.rerun}, red first and then passed: ${r.passedAfterRerun}.`,
    `Attempts with at least one job: ${list(r.attempts)}. Commits with more than one run: ${r.sameCommit}.`,
    `\nWall time by run shape (first attempts for passed, p50 / p95). A shape is the set of jobs that ran.\n`,
    table(['Shape', 'Jobs', 'Passed', 'Time passed', 'Failed', 'Time failed', 'Cancelled'], r.shapes.slice(0, 12).map(s =>
      [s.shape.slice(0, 160), s.jobs, s.passed.n, pair([s.passed.p50, s.passed.p95]), s.failed.n, pair([s.failed.p50, s.failed.p95]), s.cancelled])),
    `\nJobs, passed only for times (p50 / p95). Minutes are rounded up for each job and include all outcomes.\n`,
    table(['Job', 'Passed', 'Failed', 'Cancelled', 'Minutes', 'Wait', 'Total', ...PARTS], r.jobs.slice(0, 30).map(j =>
      [j.name.slice(0, 80), j.passed, j.failed, j.cancelled, j.minutes, pair(j.wait), pair(j.total), ...PARTS.map(key => pair(j[key]))])),
    `\nFirst failed step\n`, table(['Job > step', 'Failures'], r.failedSteps.slice(0, 20)),
    `\nRunner minutes\n`, table(['Label', 'Jobs', 'Minutes', 'In failed attempts', 'In cancelled attempts'], r.minutes.map(m => [m.label, m.jobs, m.all, m.inFailedRuns, m.inCancelledRuns])),
    `\nJobs that ended without a runner\n`,
    table(['Job [label]', 'Times', 'Wait p50', 'Longest wait', 'Label got a runner in this window'], r.noRunner.map(n => [n.job.slice(0, 120), n.n, time(n.waitP50), time(n.waitMax), n.labelWorksElsewhere ? 'yes' : 'NO'])),
  ].join('\n')
}

async function main(argv) {
  const options = {}
  for (let i = 0; i < argv.length; i += 2) {
    const name = /^--(repo|from|to|workflow|out)$/.exec(argv[i])?.[1]
    if (!name || argv[i + 1] === undefined) throw new Error(usage)
    options[name] = argv[i + 1]
  }
  const day = /^\d{4}-\d{2}-\d{2}$/
  if (!/^[\w.-]+\/[\w.-]+$/.test(options.repo || '') || !day.test(options.from || '') || !day.test(options.to || '')) throw new Error(usage)
  const from = Date.parse(`${options.from}T00:00:00Z`)
  const to = Math.min(Date.parse(`${options.to}T23:59:59Z`), Math.floor(Date.now() / 1000) * 1000)
  if (!(from < to)) throw new Error(usage)
  const save = (name, data) => {
    if (!options.out) return
    fs.mkdirSync(options.out, { recursive: true })
    fs.writeFileSync(path.join(options.out, name), JSON.stringify(data))
  }
  let base = `repos/${options.repo}/actions/runs`
  if (options.workflow) {
    const url = page => `repos/${options.repo}/actions/workflows?per_page=100&page=${page}`
    const first = await get(url(1))
    const rest = await Promise.all(range(2, Math.ceil(first.total_count / 100)).map(page => get(url(page))))
    const workflows = [first, ...rest].flatMap(page => page.workflows)
    const found = workflows.filter(item => [item.name, item.path, path.basename(item.path)].includes(options.workflow))
    if (found.length !== 1) throw new Error(`Found ${found.length} workflows with this name. Names: ${workflows.map(item => item.name).join(', ')}`)
    base = `repos/${options.repo}/actions/workflows/${found[0].id}/runs`
  }
  const runs = await fetchRuns(get, base, from, to)
  save('runs.json', runs)
  if (!options.workflow) {
    console.log(`Runs: ${runs.length}\n`)
    console.log(table(['Workflow', 'Event', 'Runs', 'Results'], [...group(runs, run => `${run.path}\0${run.event}`).values()].sort((a, b) => b.length - a.length)
      .map(items => [items[0].path.replace('.github/workflows/', ''), items[0].event, items.length, list(tally(items, run => run.conclusion || run.status))])))
    return
  }
  // A skipped run started no job, unless an earlier attempt did.
  const wanted = runs.filter(run => run.status === 'completed' && (run.conclusion !== 'skipped' || run.run_attempt > 1))
  const { remaining } = (await get('rate_limit')).resources.core
  if (remaining < wanted.length * 1.2) throw new Error(`${wanted.length} runs need more requests than the ${remaining} that GitHub allows now. Use a shorter period.`)
  const jobs = (await pool(wanted, 16, run => fetchJobs(get, options.repo, run.id))).flat()
  save('jobs.json', jobs)
  console.log(render(analyze(runs, jobs)))
}

module.exports = { analyze, fetchJobs, fetchRuns, part, percentile }
if (require.main === module) main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1 })
