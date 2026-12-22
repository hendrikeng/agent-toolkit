// Measures one local page with the Playwright of the audited project. Writes only to $D.
//   measure <url> <label> [--desktop] [--runs 5] [--click <selector>]
//   shot    <url> <label> [--mask <selector>]...
//   compare <label-a> <label-b>
// Environment: D = work directory, APP_DIR = app directory, AUTH = optional storageState file.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')

const { D, APP_DIR, AUTH } = process.env
const [command, ...rest] = process.argv.slice(2)
const positional = [], options = { runs: 5, mask: [] }
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === '--desktop') options.desktop = true
  else if (rest[i] === '--runs') options.runs = Number(rest[++i])
  else if (rest[i] === '--click') options.click = rest[++i]
  else if (rest[i] === '--mask') options.mask.push(rest[++i])
  else if (rest[i].startsWith('--')) throw Error(`Unknown option: ${rest[i]}`)
  else positional.push(rest[i])
}
if (!D || !APP_DIR || !['measure', 'shot', 'compare'].includes(command) || positional.length !== 2) throw Error('Usage: D=<dir> APP_DIR=<app> node page-speed.cjs measure|shot <url> <label> | compare <label-a> <label-b>')
if (!Number.isInteger(options.runs) || options.runs < 1) throw Error('--runs needs a whole number above 0.')
const file = name => {
  if (!/^[\w-]+$/.test(name)) throw Error(`A label has only letters, digits, "_" and "-": ${name}`)
  return path.join(D, name)
}
const { chromium } = createRequire(path.resolve(APP_DIR, 'package.json'))('@playwright/test')
const phoneAgent = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36'
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true, userAgent: phoneAgent }
const desktop = { viewport: { width: 1440, height: 900 } }
const devices = [phone, desktop]
// CLS is the largest group of shifts: at most 1 s between two shifts, and at most 5 s for the group.
const layoutShift = shifts => {
  let largest = 0, sum = 0, first = -Infinity, last = -Infinity
  for (const [time, value] of shifts) {
    if (time - last < 1000 && time - first < 5000) sum += value
    else { sum = value; first = time }
    last = time
    largest = Math.max(largest, sum)
  }
  return largest
}
const median = list => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const spread = list => ({ median: +median(list).toFixed(3), min: Math.min(...list), max: Math.max(...list) })

// Only this computer resolves, so no request reaches a real service.
const launch = () => chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'] })
const localUrl = value => {
  const url = new URL(value)
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw Error(`Only a local page is allowed: ${url.hostname}`)
  return url.href
}
const context = (browser, device) => browser.newContext({ ...device, serviceWorkers: 'block', ...(AUTH ? { storageState: AUTH } : {}) })

async function measure(url, label) {
  const browser = await launch(), runs = [], blocked = new Set()
  const device = options.desktop ? desktop : phone
  try {
    // One load that does not count, so that no run meets a cold server.
    const warm = await context(browser, device)
    await (await warm.newPage()).goto(url, { waitUntil: 'load', timeout: 60000 })
    await warm.close()
    for (let run = 0; run < options.runs; run++) {
      const ctx = await context(browser, device), page = await ctx.newPage()
      const errors = [], requests = new Map(), bytes = {}
      page.on('pageerror', error => errors.push(error.message))
      page.on('requestfailed', request => { const host = new URL(request.url()).hostname; if (!['127.0.0.1', 'localhost'].includes(host)) blocked.add(host) })
      await page.addInitScript(() => {
        const s = window.__speed = { lcp: null, shifts: [], blocking: 0, events: [] }
        const watch = (type, fn, extra) => new PerformanceObserver(list => list.getEntries().forEach(fn)).observe({ type, buffered: true, ...extra })
        watch('largest-contentful-paint', e => { s.lcp = { ms: e.startTime, element: e.element?.outerHTML.slice(0, 160) ?? null, url: e.url || null } })
        watch('layout-shift', e => { if (!e.hadRecentInput) s.shifts.push([e.startTime, e.value]) })
        watch('longtask', e => { s.blocking += Math.max(0, e.duration - 50) })
        watch('event', e => { if (e.interactionId) s.events.push(e.duration) }, { durationThreshold: 16 })
      })
      const cdp = await ctx.newCDPSession(page)
      await cdp.send('Network.enable')
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
      // Phone: the slow 4G values that Lighthouse uses for DevTools throttling. Desktop: 40 ms and 10 Mbit/s.
      await cdp.send('Network.emulateNetworkConditions', options.desktop
        ? { offline: false, latency: 40, downloadThroughput: 10240 * 128, uploadThroughput: 10240 * 128 }
        : { offline: false, latency: 562.5, downloadThroughput: 1474.56 * 128, uploadThroughput: 675 * 128 })
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: options.desktop ? 1 : 4 })
      cdp.on('Network.responseReceived', e => requests.set(e.requestId, { type: e.type, url: e.response.url }))
      cdp.on('Network.loadingFinished', e => { const r = requests.get(e.requestId); if (r) r.bytes = e.encodedDataLength })
      const response = await page.goto(url, { waitUntil: 'load', timeout: 120000 })
      await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {})
      await page.waitForTimeout(3000)
      const speed = await page.evaluate(() => {
        const s = window.__speed, ttfb = performance.getEntriesByType('navigation')[0].responseStart
        const file = s.lcp?.url && performance.getEntriesByType('resource').find(r => r.name === s.lcp.url)
        const start = file ? Math.max(ttfb, file.requestStart || file.startTime) : ttfb, end = file ? Math.max(start, file.responseEnd) : ttfb
        const requests = performance.getEntriesByType('resource').filter(r => ['fetch', 'xmlhttprequest'].includes(r.initiatorType)).map(r => ({ url: r.name, startMs: Math.round(r.startTime), waitMs: Math.round(r.responseStart - r.requestStart) }))
        return {
          ...s, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0,
          parts: s.lcp && { ttfb, loadDelay: start - ttfb, loadDuration: end - start, renderDelay: Math.max(0, s.lcp.ms - end) },
          requests: requests.sort((a, b) => b.waitMs - a.waitMs).slice(0, 5),
        }
      })
      for (const r of requests.values()) bytes[r.type] = (bytes[r.type] ?? 0) + (r.bytes ?? 0)
      const largest = [...requests.values()].filter(r => r.bytes).sort((a, b) => b.bytes - a.bytes).slice(0, 10)
      let interaction = null
      if (options.click) {
        await page.evaluate(() => { window.__speed.events = [] })
        await page.click(options.click)
        await page.waitForTimeout(1500)
        interaction = await page.evaluate(() => Math.max(0, ...window.__speed.events))
      }
      runs.push({ status: response.status(), finalUrl: page.url(), lcp: speed.lcp, fcp: speed.fcp, parts: speed.parts, requests: speed.requests, cls: layoutShift(speed.shifts), blocking: speed.blocking, bytes, interaction, errors, largest })
      await ctx.close()
    }
  } finally { await browser.close() }
  if (runs.some(r => !r.lcp)) throw Error('A run has no LCP. The page is empty, or it did not load.')
  const types = [...new Set(runs.flatMap(r => Object.keys(r.bytes)))]
  const result = {
    label, url, profile: options.desktop ? 'desktop 1440px' : 'phone 390px, slow 4G, 4x slower CPU', runs: runs.length,
    status: [...new Set(runs.map(r => r.status))], finalUrl: [...new Set(runs.map(r => r.finalUrl))],
    lcpMs: spread(runs.map(r => Math.round(r.lcp.ms))), fcpMs: spread(runs.map(r => Math.round(r.fcp))),
    lcpPartsMs: Object.fromEntries(['ttfb', 'loadDelay', 'loadDuration', 'renderDelay'].map(p => [p, Math.round(median(runs.map(r => r.parts[p])))])),
    cls: spread(runs.map(r => +r.cls.toFixed(4))), blockingMs: spread(runs.map(r => Math.round(r.blocking))),
    ...(options.click ? { interactionMs: spread(runs.map(r => r.interaction)) } : {}),
    transferredBytes: Object.fromEntries(types.map(t => [t, median(runs.map(r => r.bytes[t] ?? 0))])),
    lcpElement: runs[0].lcp, slowestRequests: runs[0].requests, largest: runs[0].largest, blockedHosts: [...blocked], pageErrors: [...new Set(runs.flatMap(r => r.errors))],
  }
  fs.writeFileSync(`${file(label)}.json`, JSON.stringify(result, null, 2))
  console.log(JSON.stringify(result, null, 2))
}

async function shot(url, label) {
  const browser = await launch()
  try {
    await Promise.all(devices.map(async device => {
      const ctx = await context(browser, device), page = await ctx.newPage()
      await page.goto(url, { waitUntil: 'load' })
      // Scroll once, so that lazy content loads.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise(r => setTimeout(r, 100)) }
        scrollTo(0, 0)
        await document.fonts.ready
      })
      await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {})
      await page.screenshot({ path: `${file(label)}-${device.viewport.width}.png`, fullPage: true, animations: 'disabled', mask: options.mask.map(s => page.locator(s)) })
      await ctx.close()
    }))
  } finally { await browser.close() }
  console.log(`Saved ${label} at ${devices.map(s => s.viewport.width).join(' and ')} px.`)
}

async function compare(a, b) {
  const browser = await launch()
  let failed = false
  try {
    const page = await browser.newPage()
    for (const { viewport: { width } } of devices) {
      const images = [a, b].map(label => fs.readFileSync(`${file(label)}-${width}.png`).toString('base64'))
      const result = await page.evaluate(async data => {
        const [one, two] = await Promise.all(data.map(async d => createImageBitmap(await (await fetch(`data:image/png;base64,${d}`)).blob())))
        if (one.width !== two.width || one.height !== two.height) return { size: [`${one.width}x${one.height}`, `${two.width}x${two.height}`] }
        const read = image => { const c = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true }); c.drawImage(image, 0, 0); return c.getImageData(0, 0, image.width, image.height).data }
        const p = read(one), q = read(two)
        let changed = 0, strongest = 0, top = null, bottom = null
        for (let i = 0; i < p.length; i += 4) {
          const change = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]))
          if (!change) continue
          changed++; strongest = Math.max(strongest, change); const y = Math.floor(i / 4 / one.width); top ??= y; bottom = y
        }
        return { changed, strongest, top, bottom }
      }, images)
      // A percentage of a full page hides a small change, so one changed pixel counts.
      const same = result.changed === 0
      if (!same) failed = true
      console.log(`${width} px: ${same ? 'same' : 'DIFFERENT'} ${JSON.stringify(result)}`)
    }
  } finally { await browser.close() }
  if (failed) process.exitCode = 1
}

const main = async () => command === 'compare' ? compare(...positional) : (command === 'measure' ? measure : shot)(localUrl(positional[0]), positional[1])
main().catch(error => { console.error(error.message); process.exitCode = 1 })
