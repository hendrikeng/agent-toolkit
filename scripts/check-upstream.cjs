#!/usr/bin/env node
// Report upstream changes for vendored skills. Read-only: it never edits files. Updates stay manual.
// Exit 0: no changes, or changes only in deferred entries. Exit 1: at least one entry that is not deferred changed. Exit 2: at least one entry failed.
'use strict'
const { execFileSync } = require('node:child_process')
const entries = require('./upstream.json')

const json = process.argv.includes('--json')
const cache = new Map()
const run = (cmd, args) => {
  const key = [cmd, ...args].join(' ')
  if (!cache.has(key)) cache.set(key, execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }))
  return cache.get(key)
}
// --jq keeps only the fields we read.
const gh = (route, jq) => JSON.parse(run('gh', ['api', route, '--jq', jq]))
const commit = (repo, ref) => gh(`repos/${repo}/commits/${ref}`, '{sha, date: .commit.committer.date}')
// The git object SHA of a file or directory at a commit, read from the tree of its parent directory. Null when the path does not exist.
function pathSha(repo, ref, p) {
  const i = p.lastIndexOf('/')
  const tree = gh(`repos/${repo}/git/trees/${ref}:${i < 0 ? '' : p.slice(0, i)}`, '[.tree[] | {path, sha}]')
  return tree.find(e => e.path === p.slice(i + 1))?.sha ?? null
}

function check(entry) {
  if (entry.npm) {
    const latest = run('npm', ['view', entry.npm, 'version']).trim()
    return { upstream: `npm:${entry.npm}`, changedPaths: [], commits: [], latest, changed: latest !== entry.pin, url: `https://www.npmjs.com/package/${entry.npm}?activeTab=versions` }
  }
  const pin = commit(entry.repo, entry.pin)
  const head = commit(entry.repo, 'HEAD')
  const changedPaths = entry.paths.filter(p => {
    const before = pathSha(entry.repo, pin.sha, p)
    if (!before) throw new Error(`${p} does not exist at the pin`)
    return before !== pathSha(entry.repo, head.sha, p)
  })
  // Extra information only: the commits that touched each changed path since the pin date (first 100 for each path).
  const commits = []
  for (const p of changedPaths) {
    for (const c of gh(`repos/${entry.repo}/commits?path=${encodeURIComponent(p)}&since=${pin.date}&per_page=100`, '[.[] | {sha, message: (.commit.message | split("\\n")[0])}]')) {
      if (c.sha !== pin.sha && !commits.some(x => x.sha === c.sha)) commits.push(c)
    }
  }
  return { upstream: entry.repo, head: head.sha, changedPaths, commits, changed: changedPaths.length > 0, url: `https://github.com/${entry.repo}/compare/${entry.pin.slice(0, 12)}...${head.sha.slice(0, 12)}` }
}

const results = entries.map(entry => {
  const base = { skill: entry.skill, pin: entry.pin, ...(entry.deferred && { deferred: entry.deferred }) }
  try {
    return { ...base, ...check(entry) }
  } catch (e) {
    const detail = (e.stderr || e.message || String(e)).toString().trim().split('\n')[0]
    return { ...base, upstream: entry.repo || `npm:${entry.npm}`, error: detail }
  }
})

if (json) {
  process.stdout.write(JSON.stringify(results, null, 2) + '\n')
} else {
  const rows = [['SKILL', 'UPSTREAM', 'NEW', 'CHANGED PATHS', 'COMPARE']]
  for (const r of results) {
    const paths = r.changedPaths || []
    const shown = [paths.slice(0, 3).join(', '), paths.length > 3 && `(+${paths.length - 3} more)`].filter(Boolean).join(' ')
    const status = r.deferred ? 'deferred' : r.latest ? `${r.pin} -> ${r.latest}` : `${r.commits.length} commits`
    if (r.error) rows.push([r.skill, r.upstream, 'ERROR', r.error, ''])
    else rows.push([r.skill, r.upstream, r.changed || r.deferred ? status : '-', shown, r.changed ? r.url : ''])
  }
  const widths = rows[0].map((_, i) => Math.max(...rows.map(r => r[i].length)))
  for (const r of rows) process.stdout.write(r.map((cell, i) => i === r.length - 1 ? cell : cell.padEnd(widths[i])).join('  ').trimEnd() + '\n')
  const deferred = results.filter(r => r.deferred)
  if (deferred.length) process.stdout.write(`\n${deferred.map(r => `Deferred ${r.skill}: ${r.deferred}`).join('\n')}\n`)
}
process.exitCode = results.some(r => r.error) ? 2 : results.some(r => r.changed && !r.deferred) ? 1 : 0
