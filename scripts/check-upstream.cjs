#!/usr/bin/env node
// Report upstream changes for vendored skills. Read-only: it never edits files. Updates stay manual.
// Exit 0: no changes. Exit 1: at least one skill has upstream changes. Exit 2: at least one entry failed.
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
// --jq keeps only the fields we read; full compare responses include patches and overflow the buffer.
const gh = (route, jq) => JSON.parse(run('gh', ['api', route, '--jq', jq]))
const under = (file, paths) => paths.some(p => file === p || file.startsWith(p + '/'))

function check(entry) {
  if (entry.npm) {
    const latest = run('npm', ['view', entry.npm, 'version']).trim()
    return { upstream: `npm:${entry.npm}`, commits: [], files: [], latest, changed: latest !== entry.pin, url: `https://www.npmjs.com/package/${entry.npm}?activeTab=versions` }
  }
  // shortcut: the compare API lists at most 300 files; the result marks a cut list, page it if that happens often.
  const compare = gh(`repos/${entry.repo}/compare/${entry.pin}...HEAD`, '{since: .base_commit.commit.committer.date, files: [.files[]?.filename], truncated: ((.files | length) >= 300)}')
  const files = compare.files.filter(f => under(f, entry.paths))
  // Path commits come from the commits API, because compare lists only the first 250 commits after the pin.
  const commits = []
  for (const p of entry.paths) {
    for (const c of gh(`repos/${entry.repo}/commits?path=${encodeURIComponent(p)}&since=${compare.since}&per_page=100`, '[.[] | {sha, message: (.commit.message | split("\\n")[0])}]')) {
      if (c.sha !== entry.pin && !commits.some(x => x.sha === c.sha)) commits.push(c)
    }
  }
  return { upstream: entry.repo, commits, files, truncated: compare.truncated, changed: files.length + commits.length > 0, url: `https://github.com/${entry.repo}/compare/${entry.pin.slice(0, 12)}...HEAD` }
}

const results = entries.map(entry => {
  try {
    return { skill: entry.skill, pin: entry.pin, ...check(entry) }
  } catch (e) {
    const detail = (e.stderr || e.message || String(e)).toString().trim().split('\n')[0]
    return { skill: entry.skill, pin: entry.pin, upstream: entry.repo || `npm:${entry.npm}`, error: detail }
  }
})

if (json) {
  process.stdout.write(JSON.stringify(results, null, 2) + '\n')
} else {
  const rows = [['SKILL', 'UPSTREAM', 'NEW', 'CHANGED FILES', 'COMPARE']]
  for (const r of results) {
    const files = r.files || []
    const shown = [files.slice(0, 3).join(', '), files.length > 3 && `(+${files.length - 3} more)`, r.changed && r.truncated && '(GitHub cut the file list)'].filter(Boolean).join(' ')
    if (r.error) rows.push([r.skill, r.upstream, 'ERROR', r.error, ''])
    else if (r.latest) rows.push([r.skill, r.upstream, r.changed ? `${r.pin} -> ${r.latest}` : '-', '', r.changed ? r.url : ''])
    else rows.push([r.skill, r.upstream, r.changed ? String(r.commits.length) : '-', shown, r.changed ? r.url : ''])
  }
  const widths = rows[0].map((_, i) => Math.max(...rows.map(r => r[i].length)))
  for (const r of rows) process.stdout.write(r.map((cell, i) => i === r.length - 1 ? cell : cell.padEnd(widths[i])).join('  ').trimEnd() + '\n')
}
process.exitCode = results.some(r => r.error) ? 2 : results.some(r => r.changed) ? 1 : 0
