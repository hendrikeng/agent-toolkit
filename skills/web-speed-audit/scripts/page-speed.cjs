// Measures one local page with the Playwright of the audited project. Writes only to $D.
//   measure <url> <label> [--desktop] [--runs 5] [--ready <selector>] [--click <selector> [--click-ready <selector>]]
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
  else if (rest[i] === '--click-ready') options.clickReady = rest[++i]
  else if (rest[i] === '--ready') options.ready = rest[++i]
  else if (rest[i] === '--mask') options.mask.push(rest[++i])
  else if (rest[i].startsWith('--')) throw Error(`Unknown option: ${rest[i]}`)
  else positional.push(rest[i])
}
if (!D || !APP_DIR || !['measure', 'shot', 'compare'].includes(command) || positional.length !== 2) throw Error('Usage: D=<dir> APP_DIR=<app> node page-speed.cjs measure|shot <url> <label> | compare <label-a> <label-b>')
if (!Number.isInteger(options.runs) || options.runs < 1) throw Error('--runs needs a whole number above 0.')
if (options.clickReady && !options.click) throw Error('--click-ready needs --click.')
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
const round = value => +value.toFixed(4)
const spread = list => ({ median: round(median(list)), min: round(Math.min(...list)), max: round(Math.max(...list)) })

// Only this computer resolves, so no request reaches a real service.
const launch = () => chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'] })
const localUrl = value => {
  const url = new URL(value)
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw Error(`Only a local page is allowed: ${url.hostname}`)
  return url.href
}
const context = (browser, device) => browser.newContext({ ...device, serviceWorkers: 'block', ignoreHTTPSErrors: true, ...(AUTH ? { storageState: AUTH } : {}) })

// Records each request. DevTools times include the simulated latency, and the times of the page do not.
async function track(ctx, page) {
  const cdp = await ctx.newCDPSession(page), requests = [], open = new Map()
  let changed = Date.now()
  const end = (e, bytes) => { const r = open.get(e.requestId); if (r) { r.end = e.timestamp; r.bytes = bytes; open.delete(e.requestId); changed = Date.now() } }
  await cdp.send('Network.enable')
  cdp.on('Network.requestWillBeSent', e => {
    if (!e.request.url.startsWith('http')) return
    changed = Date.now()
    // A redirect keeps its request ID. The first start time counts.
    if (open.has(e.requestId)) { open.get(e.requestId).url = e.request.url; return }
    const r = { method: e.request.method, url: e.request.url, type: e.type, start: e.timestamp, wall: e.wallTime, bytes: 0 }
    requests.push(r); open.set(e.requestId, r)
  })
  cdp.on('Network.responseReceived', e => { const r = open.get(e.requestId); if (r) { r.type = e.type; r.response = e.timestamp; r.stream = e.response.mimeType === 'text/event-stream' } })
  cdp.on('Network.loadingFinished', e => end(e, e.encodedDataLength))
  cdp.on('Network.loadingFailed', e => end(e, 0))
  // An event stream never ends, so it does not count as an open request.
  const settle = async () => {
    for (const limit = Date.now() + 30000; Date.now() < limit; await page.waitForTimeout(100))
      if (Date.now() - changed >= 500 && ![...open.values()].some(r => !r.stream)) return true
    return false
  }
  return { cdp, requests, settle }
}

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
      const errors = [], bytes = {}
      page.on('pageerror', error => errors.push(error.message))
      page.on('requestfailed', request => { const host = new URL(request.url()).hostname; if (!['127.0.0.1', 'localhost'].includes(host)) blocked.add(host) })
      await page.addInitScript(ready => {
        const s = window.__speed = { lcp: null, shifts: [], tasks: [], events: [], ready: null }
        const watch = (type, fn, extra) => new PerformanceObserver(list => list.getEntries().forEach(fn)).observe({ type, buffered: true, ...extra })
        watch('largest-contentful-paint', e => { s.lcp = { ms: e.startTime, element: e.element?.outerHTML.slice(0, 160) ?? null, url: e.url || null } })
        watch('layout-shift', e => { if (!e.hadRecentInput) s.shifts.push([e.startTime, e.value]) })
        watch('longtask', e => { s.tasks.push([e.startTime, e.startTime + e.duration]) })
        watch('event', e => { if (e.interactionId) s.events.push(e.duration) }, { durationThreshold: 16 })
        // React and Vue 3 mark an element when they connect its event handlers.
        const timer = ready && setInterval(() => {
          const node = document.querySelector(ready)
          if (!node || !Reflect.ownKeys(node).some(key => typeof key === 'symbol' ? key.description === '_vei' : key.startsWith('__reactProps$') || key === '_vei')) return
          s.ready = performance.now(); clearInterval(timer)
        }, 20)
      }, options.ready)
      const { cdp, requests, settle } = await track(ctx, page)
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
      // Phone: the slow 4G values that Lighthouse uses for DevTools throttling. Desktop: 40 ms and 10 Mbit/s.
      await cdp.send('Network.emulateNetworkConditions', options.desktop
        ? { offline: false, latency: 40, downloadThroughput: 10240 * 128, uploadThroughput: 10240 * 128 }
        : { offline: false, latency: 562.5, downloadThroughput: 1474.56 * 128, uploadThroughput: 675 * 128 })
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: options.desktop ? 1 : 4 })
      const response = await page.goto(url, { waitUntil: 'load', timeout: 120000 })
      const settled = await settle()
      await page.waitForTimeout(3000)
      const finalUrl = page.url()
      const speed = await page.evaluate(() => ({
        ...window.__speed, origin: performance.timeOrigin, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0,
        waits: performance.getEntriesByType('resource').filter(r => ['fetch', 'xmlhttprequest'].includes(r.initiatorType)).map(r => ({ url: r.name, startMs: Math.round(r.startTime), waitMs: Math.round(r.responseStart - r.requestStart) })),
      }))
      const loaded = [...requests], doc = loaded.find(r => r.type === 'Document')
      const ms = time => time === undefined ? null : Math.max(0, (time - doc.start) * 1000 + doc.wall * 1000 - speed.origin)
      const show = r => ({ method: r.method, type: r.type, url: r.url, startMs: Math.round(ms(r.start)), endMs: r.end === undefined ? null : Math.round(ms(r.end)), bytes: r.bytes })
      const ttfb = ms(doc.response), asset = speed.lcp?.url && loaded.find(r => r.url === speed.lcp.url && r.end !== undefined)
      const start = asset ? Math.max(ttfb, ms(asset.start)) : ttfb, end = asset ? Math.max(start, ms(asset.end)) : ttfb
      const parts = speed.lcp && { ttfb, loadDelay: start - ttfb, loadDuration: end - start, renderDelay: Math.max(0, speed.lcp.ms - end) }
      // Blocking time starts at the first paint, as in Lighthouse. It ends when the page is quiet.
      const blocking = speed.tasks.reduce((sum, [from, to]) => sum + Math.max(0, to - Math.max(from, speed.fcp) - 50), 0)
      const counts = {}
      for (const r of loaded) { bytes[r.type] = (bytes[r.type] ?? 0) + r.bytes; const key = `${r.method} ${r.url}`; counts[key] = (counts[key] ?? 0) + 1 }
      let interaction = null, clickReady = null, clickRequests
      if (options.click) {
        await page.evaluate(selector => {
          const s = window.__speed, visible = () => [...document.querySelectorAll(selector)].some(node => node.checkVisibility({ visibilityProperty: true }) && node.getClientRects().length)
          s.events = []
          if (!selector) return
          if (visible()) throw Error('The --click-ready element is visible before the click.')
          addEventListener('pointerdown', () => {
            const from = performance.now(), look = () => { if (visible()) s.clickReady = performance.now() - from; else requestAnimationFrame(look) }
            look()
          }, { capture: true, once: true })
        }, options.clickReady)
        await page.click(options.click)
        if (options.clickReady) clickReady = await (await page.waitForFunction(() => window.__speed?.clickReady, null, { timeout: 30000 })).jsonValue()
        await page.waitForTimeout(1500)
        interaction = await page.evaluate(() => Math.max(0, ...(window.__speed?.events ?? [])))
        clickRequests = requests.slice(loaded.length).map(show)
      }
      runs.push({
        status: response.status(), finalUrl, settled, lcp: speed.lcp, fcp: speed.fcp, parts, ready: speed.ready, cls: layoutShift(speed.shifts), blocking, bytes, interaction, clickReady, errors,
        slowestRequests: speed.waits.sort((a, b) => b.waitMs - a.waitMs).slice(0, 5), repeated: Object.fromEntries(Object.entries(counts).filter(([, count]) => count > 1)),
        requests: loaded.map(show), clickRequests,
      })
      await ctx.close()
    }
  } finally { await browser.close() }
  if (runs.some(r => !r.lcp)) throw Error('A run has no LCP. The page is empty, or it did not load.')
  if (options.ready && runs.some(r => r.ready === null)) throw Error('The --ready element never reacted. The selector is wrong, or the page does not use React or Vue 3.')
  const types = [...new Set(runs.flatMap(r => Object.keys(r.bytes)))]
  const result = {
    label, url, profile: options.desktop ? 'desktop 1440px' : 'phone 390px, slow 4G, 4x slower CPU', runs: runs.length,
    settled: runs.every(r => r.settled), status: [...new Set(runs.map(r => r.status))], finalUrl: [...new Set(runs.map(r => r.finalUrl))],
    lcpMs: spread(runs.map(r => Math.round(r.lcp.ms))), fcpMs: spread(runs.map(r => Math.round(r.fcp))),
    lcpPartsMs: Object.fromEntries(['ttfb', 'loadDelay', 'loadDuration', 'renderDelay'].map(p => [p, Math.round(median(runs.map(r => r.parts[p])))])),
    cls: spread(runs.map(r => +r.cls.toFixed(4))), blockingMs: spread(runs.map(r => Math.round(r.blocking))),
    ...(options.ready ? { readyMs: spread(runs.map(r => Math.round(r.ready))) } : {}),
    ...(options.click ? { interactionMs: spread(runs.map(r => r.interaction)) } : {}),
    ...(options.clickReady ? { clickReadyMs: spread(runs.map(r => Math.round(r.clickReady))) } : {}),
    requestCount: spread(runs.map(r => r.requests.length)),
    transferredBytes: Object.fromEntries(types.map(t => [t, median(runs.map(r => r.bytes[t] ?? 0))])),
    lcpElements: [...new Set(runs.map(r => r.lcp.element))], blockedHosts: [...blocked], pageErrors: [...new Set(runs.flatMap(r => r.errors))],
    firstRun: { slowestRequests: runs[0].slowestRequests, repeated: runs[0].repeated, largest: [...runs[0].requests].sort((a, b) => b.bytes - a.bytes).slice(0, 10) },
  }
  // The file also has every request of every run. The terminal gets only the summary.
  fs.writeFileSync(`${file(label)}.json`, JSON.stringify({ ...result, details: runs }, null, 2))
  console.log(JSON.stringify(result, null, 2))
}

async function shot(url, label) {
  const browser = await launch()
  try {
    await Promise.all(devices.map(async device => {
      const ctx = await context(browser, device), page = await ctx.newPage(), { settle } = await track(ctx, page)
      await page.goto(url, { waitUntil: 'load' })
      // Scroll once, so that lazy content loads.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise(r => setTimeout(r, 100)) }
        scrollTo(0, 0)
        await document.fonts.ready
      })
      await settle()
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
