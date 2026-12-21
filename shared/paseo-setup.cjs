#!/usr/bin/env node
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const { isDeepStrictEqual } = require('node:util')
const { createInterface } = require('node:readline/promises')
const begin = '<!-- agent-toolkit-paseo-context -->'
const end = '<!-- /agent-toolkit-paseo-context -->'
const modes = {
  codex: { auto: 'Default Permissions', 'auto-review': 'Auto-review' },
  claude: { default: 'Always Ask', acceptEdits: 'Accept File Edits', auto: 'Auto mode' },
}
function parse(text) {
  try {
    const errors = []
    const value = require('jsonc-parser').parse(text.replace(/^\uFEFF/, ''), errors, { allowTrailingComma: true })
    if (errors.length) throw Error('Invalid JSONC')
    return value
  }
  catch { throw Error('Invalid JSON configuration or resource. Inspect it privately; setup does not print its contents.') }
}
const json = file => parse(fs.readFileSync(file, 'utf8'))

function native(args) {
  try { return JSON.parse(execFileSync('paseo', [...args, '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 })) }
  catch (error) { throw Error(`Paseo command failed (${error.code ?? error.status ?? 'invalid JSON'}). Stop and inspect the selected daemon; no retry or permission bypass was attempted.`) }
}

// Earlier preset models. Setup moves an unchanged Toolkit profile from these to the current preset model.
const previousModels = { 'claude-opus-5-6': ['claude-opus-5-5'] }

function prepareSetup({ config, presets, context, resources, previousPrompt, selections, providers, models, installContext = false }) {
  const profiles = config.daemon?.agentProfiles ?? []
  if (!Array.isArray(profiles) || profiles.some(p => !p || typeof p.id !== 'string' || typeof p.name !== 'string')) throw Error('Invalid existing profile list.')
  if (new Set(profiles.map(p => p.id)).size !== profiles.length) throw Error('Duplicate existing profile IDs require reconciliation.')
  const next = [...profiles], added = [], preserved = [], updated = []
  for (const preset of presets) {
    const matches = profiles.filter(p => p.name === preset.name)
    if (matches.length > 1) throw Error(`Ambiguous profile name: ${preset.name}`)
    if (matches.length) {
      // Notes and the model are Toolkit text. Refresh them only when the model is this or an earlier preset model and the effort matches. Move a model only when the provider lists the new one. Other changes stay human choices.
      const existing = matches[0]
      const available = models[existing.provider]?.find(m => m.id === preset.model)?.thinkingOptionIds?.includes(preset.thinkingOptionId)
      const owned = existing.model === preset.model || (available && previousModels[preset.model]?.includes(existing.model))
      if (owned && existing.thinkingOptionId === preset.thinkingOptionId && (existing.model !== preset.model || existing.notes !== preset.notes)) {
        next[next.indexOf(existing)] = { ...existing, model: preset.model, notes: preset.notes }
        updated.push(preset.name)
      } else preserved.push(preset.name)
      continue
    }
    const family = preset.provider, selection = selections[family]
    if (!selection) continue
    if (!Object.hasOwn(modes[family] ?? {}, selection.modeId)) throw Error(`Select an explicit supported ${family} permission mode.`)
    const provider = providers.find(p => p.provider === selection.provider)
    if (!provider || provider.status !== 'available' || provider.enabled !== 'Enabled') throw Error(`Selected provider unavailable: ${selection.provider}`)
    if (selection.provider !== family && config.agents?.providers?.[selection.provider]?.extends !== family) throw Error(`Selected alias must extend ${family}: ${selection.provider}`)
    const modeId = preset.modeId === 'plan' ? 'plan' : selection.modeId
    const label = modeId === 'plan' ? 'Plan' : modes[family][modeId]
    if (typeof provider.modes !== 'string' || !provider.modes.includes(label)) throw Error(`Required mode unavailable for ${selection.provider}: ${modeId}`)
    const model = models[selection.provider]?.find(m => m.id === preset.model)
    if (!model?.thinkingOptionIds?.includes(preset.thinkingOptionId)) throw Error(`Required model/thinking unavailable for ${selection.provider}: ${preset.model}/${preset.thinkingOptionId}`)
    const id = preset.name.toLowerCase().replace(/[ -]+/g, '-')
    if (next.some(p => p.id === id)) throw Error(`Profile ID collision: ${id}`)
    next.push({ ...preset, id, provider: selection.provider, modeId })
    added.push(preset.name)
  }
  const text = config.daemon?.appendSystemPrompt ?? ''
  if (typeof text !== 'string') throw Error('Invalid existing System Prompt.')
  if (!installContext) return { profiles: next, prompt: text, block: null, added, preserved, updated }
  const block = `${begin}\n${context.replaceAll('%TOOLKIT%', resources).trimEnd()}\n${end}`
  const start = text.indexOf(begin), stop = text.indexOf(end)
  let prompt
  if (start >= 0 || stop >= 0) {
    if (start < 0 || stop < start || text.indexOf(begin, start + begin.length) >= 0 || text.indexOf(end, stop + end.length) >= 0 || text.slice(start, stop + end.length) !== previousPrompt) throw Error('Changed or unowned Toolkit System Prompt block requires reconciliation.')
    prompt = text.slice(0, start) + block + text.slice(stop + end.length)
  } else prompt = text + (text ? '\n\n' : '') + block + '\n'
  return { profiles: next, prompt, block, added, preserved, updated }
}

function applySetup({ paseoHome, dataRoot, original, plan }, run = native) {
  const configPath = path.join(paseoHome, 'config.json')
  const receiptPath = path.join(dataRoot, `paseo-${createHash('sha256').update(paseoHome).digest('hex').slice(0, 16)}.json`)
  const unchanged = expected => {
    if (fs.readFileSync(configPath, 'utf8') !== expected) throw Error('Paseo configuration changed during setup. Stop without overwriting concurrent edits.')
  }
  const old = parse(original)
  const changeProfiles = !isDeepStrictEqual(old.daemon?.agentProfiles ?? [], plan.profiles)
  const changePrompt = (old.daemon?.appendSystemPrompt ?? '') !== plan.prompt
  unchanged(original)
  if (!changeProfiles && !changePrompt) return { added: [], preserved: plan.preserved, backup: null }
  fs.mkdirSync(path.join(dataRoot, 'backups'), { recursive: true, mode: 0o700 })
  const backup = fs.mkdtempSync(path.join(dataRoot, 'backups/paseo-'))
  fs.writeFileSync(path.join(backup, 'config.json'), original, { mode: 0o600, flag: 'wx' })
  if (fs.existsSync(receiptPath)) fs.copyFileSync(receiptPath, path.join(backup, 'receipt.json'))
  let expected = original
  function save(field, value) {
    unchanged(expected)
    const before = parse(expected)
    // ponytail: native CLI has no compare-and-swap; keep the profile editor idle during setup.
    const result = run(['daemon', 'config', 'set', field, JSON.stringify(value), '--home', paseoHome])
    if (result?.applied === false || result?.overrideControlledPaths?.includes(field) || result?.restartRequiredPaths?.includes(field)) throw Error(`Saved ${field}, but its runtime application needs human inspection. No restart was attempted.`)
    expected = fs.readFileSync(configPath, 'utf8')
    const current = parse(expected)
    const key = field.slice('daemon.'.length)
    if (!isDeepStrictEqual(current.daemon?.[key], value)) throw Error(`Paseo did not persist the requested ${field}.`)
    before.daemon ??= {}
    before.daemon[key] = value
    if (!isDeepStrictEqual(before, current)) throw Error('Other configuration changed during the native save. Stop before further writes and inspect the backup.')
  }
  try {
    if (changeProfiles) save('daemon.agentProfiles', plan.profiles)
    if (changePrompt) save('daemon.appendSystemPrompt', plan.prompt)
    return { added: plan.added, preserved: plan.preserved, backup }
  } catch (error) {
    throw Error(`${error.message} Setup can be partially saved. Inspect ${configPath} and private backup ${backup}; no automatic rollback or restart was attempted.`)
  } finally {
    // A native set can persist successfully and then fail while reloading. Retain
    // ownership only when the exact context is actually present, even on that path.
    try {
      if (plan.block !== null && json(configPath).daemon?.appendSystemPrompt === plan.prompt) {
        const temporary = `${receiptPath}.${process.pid}.tmp`
        fs.writeFileSync(temporary, JSON.stringify({ paseoHome, prompt: plan.block }, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
        fs.renameSync(temporary, receiptPath)
      }
    } catch { throw Error(`Setup receipt could not be saved. Inspect ${configPath} and private backup ${backup} before retrying.`) }
  }
}

function installToolTrust({ paseoHome, resources }, run = native) {
  const id = 'agent-toolkit-paseo-tool-trust', source = path.join(resources, 'paseo/tool-trust')
  const installed = run(['plugin', 'ls', '--home', paseoHome])
  if (!Array.isArray(installed)) throw Error('Unexpected plugin discovery response.')
  const existing = installed.find(plugin => plugin.id === id)
  if (existing && (typeof existing.path !== 'string' || path.resolve(existing.path) !== source)) throw Error('Existing Paseo tool-trust plugin has another source. Reconcile it in your trusted terminal; nothing changed.')
  const enabled = run(['daemon', 'config', 'get', 'pluginsEnabled', '--home', paseoHome])
  if (enabled.path !== 'pluginsEnabled' || typeof enabled.set !== 'boolean') throw Error('Unexpected plugin trust configuration response.')
  if (!enabled.set || enabled.value !== true) {
    const result = run(['daemon', 'config', 'set', 'pluginsEnabled', 'true', '--home', paseoHome])
    if (result?.applied === false || result?.restartRequiredPaths?.includes('pluginsEnabled') || result?.overrideControlledPaths?.includes('pluginsEnabled')) throw Error('Plugin enablement needs human inspection; no restart attempted.')
  }
  if (!existing) run(['plugin', 'install', source, '--home', paseoHome])
  else if (existing.enabled !== true) run(['plugin', 'enable', id, '--home', paseoHome])
  else run(['plugin', 'reload', id, '--home', paseoHome])
  const plugins = run(['plugin', 'ls', '--home', paseoHome])
  if (!Array.isArray(plugins) || !plugins.some(plugin => plugin.id === 'agent-toolkit-paseo-tool-trust' && plugin.status === 'running')) throw Error('Paseo tool trust did not reach running status. Inspect native plugin logs; no retry attempted.')
}

// Toolkit schedules. Setup owns a schedule by the ID in its schedule receipt. It adopts an unowned schedule by name only if
// the schedule is identical, and it never overwrites a schedule that changed in Paseo since setup last saved it.
const digest = paseoHome => createHash('sha256').update(paseoHome).digest('hex').slice(0, 16)
const scheduleFields = s => ({ name: s.name, prompt: s.prompt, cron: s.cadence?.expression, timezone: s.cadence?.timezone, provider: s.target?.config?.provider, model: s.target?.config?.model, mode: s.target?.config?.modeId, archiveOnFinish: s.target?.config?.archiveOnFinish, cwd: s.target?.config?.cwd })

function prepareSchedules({ definitions, live, owned, resources, repo }) {
  return definitions.map(d => {
    const want = { name: d.name, prompt: d.prompt.replaceAll('%TOOLKIT%', resources).replaceAll('%REPO%', repo), cron: d.cron, timezone: d.timezone, provider: d.provider, model: d.model, mode: d.mode, archiveOnFinish: d.archiveOnFinish, cwd: repo }
    // The native update command has no thinking option, so thinking applies only when setup creates the schedule.
    const step = { name: d.name, want, thinking: d.thinking }
    const mine = owned[d.name] && live.find(s => s.id === owned[d.name].id)
    if (owned[d.name] && !mine) return { ...step, action: 'preserve', reason: 'deleted in Paseo; remove its entry from the schedule receipt to create it again' }
    if (mine) {
      const have = scheduleFields(mine)
      if (!isDeepStrictEqual(have, owned[d.name].applied)) return { ...step, action: 'preserve', id: mine.id, reason: 'changed in Paseo since the last setup' }
      if (mine.status !== 'active') return { ...step, action: 'preserve', id: mine.id, reason: `${mine.status} in Paseo` }
      return { ...step, action: isDeepStrictEqual(have, want) ? 'keep' : 'update', id: mine.id, current: mine }
    }
    const named = live.filter(s => s.name === d.name && s.status !== 'completed')
    if (named.length > 1) return { ...step, action: 'preserve', reason: 'several schedules have this name' }
    if (named.length) return isDeepStrictEqual(scheduleFields(named[0]), want) ? { ...step, action: 'adopt', id: named[0].id } : { ...step, action: 'preserve', id: named[0].id, reason: 'an unowned schedule with this name differs' }
    return { ...step, action: 'create' }
  })
}

function applySchedules({ paseoHome, dataRoot, steps }, run = native) {
  const receiptPath = path.join(dataRoot, `paseo-schedules-${digest(paseoHome)}.json`)
  const changing = steps.filter(step => ['create', 'update', 'adopt'].includes(step.action))
  if (!changing.length) return { backup: null }
  const receipt = fs.existsSync(receiptPath) ? json(receiptPath) : {}
  fs.mkdirSync(path.join(dataRoot, 'backups'), { recursive: true, mode: 0o700 })
  const backup = fs.mkdtempSync(path.join(dataRoot, 'backups/paseo-schedules-'))
  if (fs.existsSync(receiptPath)) fs.copyFileSync(receiptPath, path.join(backup, 'receipt.json'))
  for (const step of changing) if (step.current) fs.writeFileSync(path.join(backup, `${step.id}.json`), JSON.stringify(step.current, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
  const home = ['--home', paseoHome]
  const flags = w => ['--cron', w.cron, '--timezone', w.timezone, '--mode', w.mode, '--cwd', w.cwd, w.archiveOnFinish ? '--archive-on-finish' : '--no-archive-on-finish', ...home]
  try {
    for (const step of changing) {
      const w = step.want
      let id = step.id
      if (step.action === 'create') id = run(['schedule', 'create', w.prompt, '--name', w.name, '--provider', `${w.provider}/${w.model}`, '--thinking', step.thinking, ...flags(w)])?.id
      if (typeof id !== 'string') throw Error(`Paseo returned no ID for the new schedule "${step.name}". Inspect \`paseo schedule ls\`.`)
      // The user can edit a schedule in Paseo while setup waits for the confirmation.
      if (step.action !== 'create' && !isDeepStrictEqual(scheduleFields(run(['schedule', 'inspect', id, ...home])), step.current ? scheduleFields(step.current) : w)) throw Error(`Schedule "${step.name}" (${id}) changed in Paseo during setup. Run setup again.`)
      if (step.action === 'update') run(['schedule', 'update', id, '--name', w.name, '--prompt', w.prompt, '--provider', w.provider, '--model', w.model, ...flags(w)])
      if (!isDeepStrictEqual(scheduleFields(run(['schedule', 'inspect', id, ...home])), w)) throw Error(`Paseo did not save the requested schedule "${step.name}" (${id}).`)
      receipt[step.name] = { id, applied: w }
    }
    return { backup }
  } catch (error) {
    throw Error(`${error.message} Schedules can be partially saved. Inspect them and private backup ${backup}; no automatic rollback was attempted.`)
  } finally {
    const temporary = `${receiptPath}.${process.pid}.tmp`
    fs.writeFileSync(temporary, JSON.stringify(receipt, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
    fs.renameSync(temporary, receiptPath)
  }
}

async function main() {
  if (process.argv.length !== 2 || !process.stdin.isTTY || !process.stdout.isTTY) throw Error('Run ./setup-paseo.sh without arguments from a trusted human terminal.')
  const paseoHome = path.resolve(process.env.PASEO_HOME ?? path.join(os.homedir(), '.paseo'))
  const dataRoot = path.join(os.homedir(), '.local/share/agent-toolkit')
  const resources = path.join(dataRoot, 'resources')
  const configPath = path.join(paseoHome, 'config.json')
  for (const file of [paseoHome, configPath, dataRoot, resources]) if (fs.lstatSync(file).isSymbolicLink()) throw Error(`Refusing a symlink setup target: ${file}`)
  const presets = json(path.join(resources, 'shared/hosts/paseo-profiles.json'))
  const context = fs.readFileSync(path.join(resources, 'shared/hosts/paseo-context.md'), 'utf8')
  const original = fs.readFileSync(configPath, 'utf8'), config = parse(original)
  const saved = native(['daemon', 'config', 'get', 'daemon.agentProfiles', '--home', paseoHome])
  if (saved.path !== 'daemon.agentProfiles' || typeof saved.set !== 'boolean' || !isDeepStrictEqual(saved.set ? saved.value : [], config.daemon?.agentProfiles ?? [])) throw Error('Native profile discovery does not match the selected configuration. Stop before saving.')
  const providers = native(['provider', 'ls', '--home', paseoHome])
  if (!Array.isArray(providers)) throw Error('Unexpected provider discovery response.')
  const receiptPath = path.join(dataRoot, `paseo-${createHash('sha256').update(paseoHome).digest('hex').slice(0, 16)}.json`)
  if (fs.existsSync(receiptPath) && fs.lstatSync(receiptPath).isSymbolicLink()) throw Error('Refusing a symlink setup receipt.')
  const previousPrompt = fs.existsSync(receiptPath) ? json(receiptPath).prompt : undefined
  const terminal = createInterface({ input: process.stdin, output: process.stdout })
  try {
    console.log(`Selected local Paseo home: ${paseoHome}\nUses installed resource copies. Customized profiles and human System Prompt text stay intact.\nDo not edit profiles in Paseo during setup. No worker is launched; existing provider security configuration stays intact.`)
    console.log('Available provider IDs: ' + providers.filter(p => p.status === 'available' && p.enabled === 'Enabled').map(p => p.provider).join(', '))
    const selections = {}, models = {}
    for (const family of ['codex', 'claude']) {
      const provider = (await terminal.question(`${family} provider/account alias (or - to skip) [${family}]: `)).trim() || family
      if (provider === '-') continue
      if (provider !== provider.toLowerCase()) throw Error('The inspected native model command lowercases provider IDs. This alias cannot be validated safely through that route; use the native profile editor without changing accounts.')
      const defaultMode = family === 'codex' ? 'auto-review' : 'auto'
      const modeId = (await terminal.question(`${family} permission mode (${Object.keys(modes[family]).join(', ')}) [${defaultMode}]: `)).trim() || defaultMode
      selections[family] = { provider, modeId }
      models[provider] = native(['provider', 'models', provider, '--thinking', '--home', paseoHome])
      if (!Array.isArray(models[provider])) throw Error(`Unexpected model discovery response: ${provider}`)
    }
    const installContext = (await terminal.question('Add/update compact Paseo context for default primary orchestration and Toolkit guidance references? [y/N]: ')).trim().toLowerCase() === 'y'
    const trustChoice = (await terminal.question('Auto-approve allowlisted Paseo MCP tools for Codex/Claude (discovery, status, workspaces; Claude agent launches in safe modes)? Enables trusted, unsandboxed plugins on this daemon. Terminals, browser, prompts to other agents, shell, and other MCP approvals still prompt. [y/N]: ')).trim().toLowerCase()
    if (!['', 'y', 'n'].includes(trustChoice)) throw Error('Enter y or n for Paseo tool trust; no changes saved.')
    const trustTools = trustChoice === 'y'
    const definitions = json(path.join(resources, 'paseo/schedules.json'))
    const scheduleChoice = (await terminal.question(`Create or update the Toolkit Paseo schedules (${definitions.map(d => d.name).join(', ')})? Schedules that you changed in Paseo stay unchanged. [y/N]: `)).trim().toLowerCase()
    if (!['', 'y', 'n'].includes(scheduleChoice)) throw Error('Enter y or n for the Toolkit schedules; no changes saved.')
    let steps = []
    if (scheduleChoice === 'y') {
      const schedulesReceipt = path.join(dataRoot, `paseo-schedules-${digest(paseoHome)}.json`)
      if (fs.existsSync(schedulesReceipt) && fs.lstatSync(schedulesReceipt).isSymbolicLink()) throw Error('Refusing a symlink schedule receipt.')
      const owned = fs.existsSync(schedulesReceipt) ? json(schedulesReceipt) : {}
      const listed = native(['schedule', 'ls', '--home', paseoHome])
      if (!Array.isArray(listed)) throw Error('Unexpected schedule discovery response.')
      const ids = new Set(Object.values(owned).map(entry => entry.id))
      const live = listed.filter(s => ids.has(s.id) || definitions.some(d => d.name === s.name)).map(s => native(['schedule', 'inspect', s.id, '--home', paseoHome]))
      steps = prepareSchedules({ definitions, live, owned, resources, repo: path.resolve(__dirname, '..') })
    }
    const plan = prepareSetup({ config, presets, context, resources, previousPrompt, selections, providers, models, installContext })
    console.log(`Add: ${plan.added.join(', ') || 'none'}\nUpdate notes or model: ${plan.updated.join(', ') || 'none'}\nPreserve existing: ${plan.preserved.join(', ') || 'none'}\n${installContext ? 'Add/update only the owned, compact Paseo context in System Prompt.' : 'Leave the System Prompt unchanged.'}\n${trustTools ? 'Enable plugins and install Paseo MCP tool trust.' : 'Leave plugin trust unchanged.'} Provider modes and tool-injection settings stay unchanged.`)
    if (steps.length) console.log('Schedules: ' + steps.map(step => `${step.action} "${step.name}"${step.reason ? ` (${step.reason})` : ''}`).join(', '))
    if ((await terminal.question(`Save these changes through the native Paseo CLI? [y/N]: `)).trim().toLowerCase() !== 'y') { console.log('Cancelled. No changes saved.'); return }
    const result = applySetup({ paseoHome, dataRoot, original, plan })
    if (trustTools) installToolTrust({ paseoHome, resources })
    const schedules = applySchedules({ paseoHome, dataRoot, steps })
    if (schedules.backup) console.log(`Saved the Toolkit schedules. Private backup: ${schedules.backup}`)
    console.log(`Added ${result.added.length} profiles. ${result.backup ? `Private backup: ${result.backup}` : 'Profiles already configured.'}\nStart fresh Paseo sessions and verify effective settings, features, and skill loading. Tool injection still needs your deliberate host selection.`)
  } finally { terminal.close() }
}

module.exports = { prepareSetup, applySetup, installToolTrust, prepareSchedules, applySchedules }
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1 })
