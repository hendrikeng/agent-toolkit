const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const { prepareSetup, applySetup, installToolTrust, prepareSchedules, applySchedules } = require('./paseo-setup.cjs')
const presets = JSON.parse(fs.readFileSync(path.join(__dirname, 'hosts/paseo-profiles.json'), 'utf8'))

test('tool trust uses the selected daemon, preserves an enabled switch, and requires a running plugin', () => {
  for (const enabled of [true, false]) {
   for (const existing of [undefined, { enabled: true }, { enabled: false }]) {
    const calls = []
    let listed = false
    installToolTrust({ paseoHome: '/selected/paseo', resources: '/installed' }, args => {
      calls.push(args)
      assert.deepEqual(args.slice(-2), ['--home', '/selected/paseo'])
      if (args[2] === 'get') return { path: 'pluginsEnabled', set: enabled, value: enabled }
      if (args[1] === 'ls') {
        const result = !listed && !existing ? [] : [{ id: 'agent-toolkit-paseo-tool-trust', path: '/installed/paseo/tool-trust', status: 'running', ...existing }]
        listed = true
        return result
      }
      return { applied: true }
    })
    assert.equal(calls.some(args => args[2] === 'set'), !enabled)
    const action = existing ? existing.enabled ? 'reload' : 'enable' : 'install'
    assert.deepEqual(calls.find(args => args[1] === action), ['plugin', action, existing ? 'agent-toolkit-paseo-tool-trust' : '/installed/paseo/tool-trust', '--home', '/selected/paseo'])
    assert.equal(calls.some(args => args[1] === 'install'), !existing)
   }
  }
  assert.throws(() => installToolTrust({ paseoHome: '/selected', resources: '/installed' }, args => {
    if (args[2] === 'get') return { path: 'pluginsEnabled', set: true, value: true }
    if (args[1] === 'ls') return [{ id: 'agent-toolkit-paseo-tool-trust', path: '/installed/paseo/tool-trust', enabled: true, status: 'failed' }]
  }), /did not reach running/)
  assert.throws(() => installToolTrust({ paseoHome: '/selected', resources: '/installed' }, args => {
    if (args[1] === 'ls') return []
    if (args[2] === 'get') return { path: 'pluginsEnabled', set: false }
    if (args[2] === 'set') return { applied: false }
    assert.fail('Must not install after a rejected enablement')
  }), /enablement needs human inspection/)
  assert.throws(() => installToolTrust({ paseoHome: '/selected', resources: '/installed' }, args => {
    if (args[1] === 'ls') return [{ id: 'agent-toolkit-paseo-tool-trust', path: '/unrelated' }]
    assert.fail('Must not change global trust or replace another source')
  }), /another source/)
})

function input(config = {}) {
  return {
    config, presets, installContext: true, resources: '/fixture/installed-resources', context: fs.readFileSync(path.join(__dirname, 'hosts/paseo-context.md'), 'utf8'),
    selections: { codex: { provider: 'codex-work', modeId: 'auto-review' }, claude: { provider: 'claude-work', modeId: 'acceptEdits' } },
    providers: [
      { provider: 'codex-work', status: 'available', enabled: 'Enabled', modes: 'Default Permissions, Auto-review, Full Access' },
      { provider: 'claude-work', status: 'available', enabled: 'Enabled', modes: 'Plan Mode, Always Ask, Accept File Edits, Auto mode, Bypass' },
    ],
    models: {
      'codex-work': [{ id: 'gpt-6.1-sol', thinkingOptionIds: ['medium', 'high'] }, { id: 'gpt-6-astra', thinkingOptionIds: ['medium', 'high'] }],
      'claude-work': [{ id: 'claude-opus-5-6', thinkingOptionIds: ['medium', 'high'] }, { id: 'claude-fable-5-2', thinkingOptionIds: ['medium', 'high'] }],
    },
  }
}
const configuration = () => ({
  version: 1,
  agents: { providers: { 'codex-work': { extends: 'codex', env: { CODEX_HOME: '/fixture/account' }, options: { sandbox_mode: 'read-only' } }, 'claude-work': { extends: 'claude' } } },
  daemon: { appendSystemPrompt: 'Human instructions.', mcp: { injectIntoAgents: false } },
})

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'toolkit-paseo-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const paseoHome = path.join(root, 'paseo'), dataRoot = path.join(root, 'toolkit')
  fs.mkdirSync(paseoHome)
  const file = path.join(paseoHome, 'config.json')
  const original = JSON.stringify(configuration())
  fs.writeFileSync(file, original)
  return { paseoHome, dataRoot, file, original }
}

// Native persistence is substituted. These checks own Toolkit's merge, backup,
// refusal, and partial-save contracts, not Paseo's implementation or live security.
function writer(file, writes) {
  return args => {
    assert.deepEqual(args.slice(0, 3), ['daemon', 'config', 'set'])
    assert.equal(args[5], '--home')
    assert.equal(args[6], path.dirname(file))
    const key = args[3].slice('daemon.'.length)
    assert.ok(['agentProfiles', 'appendSystemPrompt'].includes(key))
    const config = require('jsonc-parser').parse(fs.readFileSync(file, 'utf8'))
    config.daemon ??= {}
    config.daemon[key] = JSON.parse(args[4])
    fs.writeFileSync(file, JSON.stringify(config))
    writes.push(key)
    return { action: 'saved', applied: true }
  }
}

test('setup fills the catalog, preserves existing choices, backs up original bytes, and repeats without writes', t => {
  const f = fixture(t), config = configuration()
  const existing = { id: 'human-ui', name: 'Toolkit Med - Codex UI Worker', provider: 'another-account', model: 'human-choice', featureValues: { fast_mode: true }, notes: 'Human specialty' }
  const unrelated = { id: 'user-profile', name: 'My preset', provider: 'user-provider', featureValues: { custom: false } }
  config.daemon.agentProfiles = [existing, unrelated]
  const original = '// Human configuration comment\n' + JSON.stringify(config, null, 2).replace(/\n}$/, ',\n}')
  fs.writeFileSync(f.file, original)
  const plan = prepareSetup(input(config)), writes = []
  assert.equal(plan.added.length, 11)
  assert.deepEqual(plan.profiles[0], existing)
  assert.deepEqual(plan.profiles[1], unrelated)
  const worker = plan.profiles.find(p => p.name === 'Toolkit Med - Codex Worker')
  assert.equal(worker.provider, 'codex-work')
  assert.equal(worker.modeId, 'auto-review')
  assert.equal(worker.featureValues.plan_mode, false)
  const adviser = plan.profiles.find(p => p.name === 'Toolkit Med - Codex Adviser')
  assert.equal(adviser.model, 'gpt-6.1-sol')
  assert.equal(adviser.thinkingOptionId, 'medium')
  const high = plan.profiles.find(p => p.name === 'Toolkit High - Claude Fable Adviser')
  assert.equal(high.id, 'toolkit-high-claude-fable-adviser')
  assert.equal(high.model, 'claude-fable-5-2')
  assert.equal(high.thinkingOptionId, 'high')
  assert.equal(high.modeId, 'acceptEdits')
  const planner = plan.profiles.find(p => p.name === 'Toolkit High - Claude Fable Planner')
  assert.equal(planner.model, 'claude-fable-5-2')
  assert.equal(planner.modeId, 'plan')
  assert.equal(planner.thinkingOptionId, 'high')
  assert.equal(plan.profiles.find(p => p.name === 'Toolkit Med - Claude UI Worker').featureValues.fast_mode, false)
  const result = applySetup({ ...f, original, plan }, writer(f.file, writes))
  assert.deepEqual(writes, ['agentProfiles', 'appendSystemPrompt'])
  assert.equal(fs.readFileSync(path.join(result.backup, 'config.json'), 'utf8'), original)
  assert.equal(fs.statSync(path.join(result.backup, 'config.json')).mode & 0o777, 0o600)
  const current = JSON.parse(fs.readFileSync(f.file, 'utf8'))
  assert.deepEqual(current.agents, config.agents)
  assert.deepEqual(current.daemon.mcp, config.daemon.mcp)
  assert.ok(current.daemon.appendSystemPrompt.startsWith('Human instructions.\n\n'))
  assert.ok(current.daemon.appendSystemPrompt.includes('/fixture/installed-resources/shared/AGENTS.md'))
  const receipt = JSON.parse(fs.readFileSync(path.join(f.dataRoot, fs.readdirSync(f.dataRoot).find(n => n.endsWith('.json')))))
  const repeat = prepareSetup({ ...input(current), previousPrompt: receipt.prompt })
  const repeated = applySetup({ ...f, original: fs.readFileSync(f.file, 'utf8'), plan: repeat }, () => assert.fail('Repeat must not save configuration'))
  assert.equal(repeated.backup, null)
  assert.equal(repeat.profiles.length, 13)
  assert.deepEqual(repeat.profiles[0], existing)
})

test('setup refreshes Toolkit notes and earlier preset models only on a profile whose effort still matches the preset', () => {
  const worker = presets.find(p => p.name === 'Toolkit Med - Claude Worker')
  const stale = { ...worker, id: 'w', provider: 'claude-work', modeId: 'auto', notes: 'Old notes' }
  const changed = { ...presets.find(p => p.name === 'Toolkit Med - Claude Adviser'), id: 'a', provider: 'claude-work', modeId: 'auto', thinkingOptionId: 'high', notes: 'Old notes' }
  const orchestrator = presets.find(p => p.name === 'Toolkit Med - Claude Orchestrator')
  const earlier = { ...orchestrator, id: 'o', provider: 'claude-work', modeId: 'auto', model: 'claude-opus-5-5', notes: 'Old notes' }
  const config = configuration()
  config.daemon.agentProfiles = [stale, changed, earlier]
  const plan = prepareSetup({ ...input(config), installContext: false })
  assert.deepEqual(plan.updated, ['Toolkit Med - Claude Orchestrator', 'Toolkit Med - Claude Worker'])
  assert.deepEqual(plan.profiles[0], { ...stale, notes: worker.notes })
  assert.deepEqual(plan.profiles[1], changed)
  assert.deepEqual(plan.profiles[2], { ...earlier, model: orchestrator.model, notes: orchestrator.notes })
  const unlisted = input(config)
  unlisted.selections = { codex: unlisted.selections.codex }
  unlisted.models = { ...unlisted.models, 'claude-work': unlisted.models['claude-work'].filter(m => m.id !== orchestrator.model) }
  assert.deepEqual(prepareSetup({ ...unlisted, installContext: false }).profiles[2], earlier)
})

test('unsupported choices and ambiguous ownership refuse before mutation; an omitted family is skipped', () => {
  const base = input(configuration())
  for (const mutate of [
    v => { v.providers[0].status = 'unavailable' },
    v => { v.models['codex-work'][0].thinkingOptionIds = ['low'] },
    v => { v.config.agents.providers['codex-work'].extends = 'claude' },
    v => { v.selections.codex.modeId = 'full-access' },
    v => { v.config.daemon.agentProfiles = [{ id: 'a', name: 'Toolkit Med - Codex Worker' }, { id: 'b', name: 'Toolkit Med - Codex Worker' }] },
    v => { v.config.daemon.agentProfiles = [{ id: 'toolkit-med-codex-worker', name: 'Unrelated preset' }] },
    v => { v.config.daemon.appendSystemPrompt = '<!-- agent-toolkit-paseo-context -->\nUser edit\n<!-- /agent-toolkit-paseo-context -->' },
  ]) {
    const value = structuredClone(base)
    mutate(value)
    assert.throws(() => prepareSetup(value))
  }
  const oneFamily = structuredClone(base)
  delete oneFamily.selections.claude
  const plan = prepareSetup(oneFamily)
  assert.equal(plan.profiles.length, 6)
  assert.ok(plan.profiles.every(p => p.provider === 'codex-work'))
})

test('profile-only setup preserves all prompt bytes and creates no context receipt; skipping both families is a no-op', t => {
  const f = fixture(t), config = configuration()
  config.daemon.appendSystemPrompt = 'Human text\n<!-- agent-toolkit-paseo-context -->\nUnowned custom context\n<!-- /agent-toolkit-paseo-context -->\n'
  const original = JSON.stringify(config)
  fs.writeFileSync(f.file, original)
  const value = input(config)
  delete value.installContext
  const plan = prepareSetup(value), writes = []
  assert.equal(plan.block, null)
  applySetup({ ...f, original, plan }, writer(f.file, writes))
  assert.deepEqual(writes, ['agentProfiles'])
  const current = JSON.parse(fs.readFileSync(f.file, 'utf8'))
  assert.equal(current.daemon.appendSystemPrompt, config.daemon.appendSystemPrompt)
  assert.equal(fs.readdirSync(f.dataRoot).filter(n => n.endsWith('.json')).length, 0)
  const skipped = prepareSetup({ ...value, config: current, selections: {} })
  const result = applySetup({ ...f, original: fs.readFileSync(f.file, 'utf8'), plan: skipped }, () => assert.fail('Skipped setup must not save'))
  assert.equal(result.backup, null)
})

test('concurrent edits stop writes; a failed native save stops the next phase and retains its backup', t => {
  const f = fixture(t), plan = prepareSetup(input(configuration()))
  fs.writeFileSync(f.file, '{"version":1,"human":"concurrent"}')
  assert.throws(() => applySetup({ ...f, plan }, () => assert.fail('No command after a concurrent edit')), /changed during setup/)
  fs.writeFileSync(f.file, f.original)
  const writes = [], save = writer(f.file, writes)
  assert.throws(() => applySetup({ ...f, plan }, args => { save(args); throw Error('Native reload failed after persistence') }), /partially saved.*private backup/)
  assert.deepEqual(writes, ['agentProfiles'])
  const current = JSON.parse(fs.readFileSync(f.file, 'utf8'))
  assert.equal(current.daemon.agentProfiles.length, 12)
  assert.equal(current.daemon.appendSystemPrompt, 'Human instructions.')
  assert.equal(fs.readdirSync(path.join(f.dataRoot, 'backups')).length, 1)
  fs.writeFileSync(f.file, f.original)
  const concurrentWrites = [], concurrentSave = writer(f.file, concurrentWrites)
  assert.throws(() => applySetup({ ...f, plan }, args => {
    concurrentSave(args)
    const changed = JSON.parse(fs.readFileSync(f.file, 'utf8'))
    changed.daemon.appendSystemPrompt = 'Human edit after profile persistence'
    fs.writeFileSync(f.file, JSON.stringify(changed))
  }), /Other configuration changed/)
  assert.deepEqual(concurrentWrites, ['agentProfiles'])
  assert.equal(JSON.parse(fs.readFileSync(f.file, 'utf8')).daemon.appendSystemPrompt, 'Human edit after profile persistence')
  fs.writeFileSync(f.file, f.original)
  const fileOnlyWrites = [], fileOnlySave = writer(f.file, fileOnlyWrites)
  assert.throws(() => applySetup({ ...f, plan }, args => {
    fileOnlySave(args)
    return { action: 'saved', applied: false }
  }), /runtime application needs human inspection/)
  assert.deepEqual(fileOnlyWrites, ['agentProfiles'])
  assert.equal(JSON.parse(fs.readFileSync(f.file, 'utf8')).daemon.appendSystemPrompt, 'Human instructions.')
})

test('prompt persistence followed by reload failure retains ownership for deliberate recovery', t => {
  const f = fixture(t), plan = prepareSetup(input(configuration())), writes = [], save = writer(f.file, writes)
  assert.throws(() => applySetup({ ...f, plan }, args => {
    save(args)
    if (args[3] === 'daemon.appendSystemPrompt') throw Error('Native reload failed after persistence')
  }), /partially saved/)
  const receipt = JSON.parse(fs.readFileSync(path.join(f.dataRoot, fs.readdirSync(f.dataRoot).find(n => n.endsWith('.json')))))
  const config = JSON.parse(fs.readFileSync(f.file, 'utf8'))
  const recovered = prepareSetup({ ...input(config), previousPrompt: receipt.prompt })
  assert.equal(recovered.prompt, config.daemon.appendSystemPrompt)
  config.daemon.appendSystemPrompt = config.daemon.appendSystemPrompt.replace(receipt.prompt, receipt.prompt.replace('\n', '\nHuman edit inside the owned block\n'))
  assert.throws(() => prepareSetup({ ...input(config), previousPrompt: receipt.prompt }), /reconciliation/)
})

// Substitutes the native schedule store. It maps the CLI flags to the fields that `paseo schedule inspect --json` returns.
function scheduleStore() {
  const schedules = new Map(), calls = []
  const value = (args, flag) => args[args.indexOf(flag) + 1]
  const run = args => {
    calls.push(args)
    assert.deepEqual(args.slice(-2), ['--home', '/selected/paseo'])
    const [, action, first] = args
    if (action === 'inspect') return structuredClone(schedules.get(first))
    const s = action === 'create' ? { id: `s${schedules.size + 1}`, prompt: first, status: 'active', target: { type: 'new-agent', config: { thinkingOptionId: value(args, '--thinking') } } } : schedules.get(first)
    if (action === 'update') s.prompt = value(args, '--prompt')
    const [provider, model] = action === 'create' ? value(args, '--provider').split('/') : [value(args, '--provider'), value(args, '--model')]
    Object.assign(s, { name: value(args, '--name'), cadence: { type: 'cron', expression: value(args, '--cron'), timezone: value(args, '--timezone') } })
    Object.assign(s.target.config, { provider, model, modeId: value(args, '--mode'), cwd: value(args, '--cwd'), archiveOnFinish: args.includes('--archive-on-finish') })
    schedules.set(s.id, s)
    return s
  }
  return { schedules, calls, run, live: () => [...schedules.values()].map(s => structuredClone(s)) }
}

test('schedules: setup creates missing ones, updates its own unchanged ones with a backup, and repeats without writes', t => {
  const f = fixture(t), store = scheduleStore(), definitions = JSON.parse(fs.readFileSync(path.join(__dirname, '../paseo/schedules.json'), 'utf8'))
  const receipt = () => JSON.parse(fs.readFileSync(path.join(f.dataRoot, fs.readdirSync(f.dataRoot).find(n => n.startsWith('paseo-schedules-')))))
  const plan = (defs = definitions) => prepareSchedules({ definitions: defs, live: store.live(), owned: fs.existsSync(f.dataRoot) ? receipt() : {}, resources: '/installed', repo: '/checkout' })
  const apply = steps => applySchedules({ paseoHome: '/selected/paseo', dataRoot: f.dataRoot, steps }, store.run)
  const created = plan()
  assert.deepEqual(created.map(step => step.action), ['create', 'create'])
  apply(created)
  const cleanup = [...store.schedules.values()].find(s => s.name === 'Daily worktree cleanup')
  assert.deepEqual([cleanup.cadence, cleanup.target.config], [{ type: 'cron', expression: '30 7 * * *', timezone: 'Europe/Berlin' }, { thinkingOptionId: 'medium', provider: 'claude', model: 'claude-opus-5-6', modeId: 'auto', cwd: '/checkout', archiveOnFinish: true }])
  assert.match(cleanup.prompt, /^Role: Adviser \(Toolkit role, see \/installed\/shared\/hosts\/paseo-roles\.md\)/)
  assert.match(cleanup.prompt, /agent-worktree-gc --apply/)
  assert.ok(![...store.schedules.values()].some(s => s.prompt.includes('%')), 'placeholders are replaced')
  assert.equal(receipt()['Daily worktree cleanup'].id, cleanup.id)
  const calls = store.calls.length
  const repeat = plan()
  assert.deepEqual(repeat.map(step => step.action), ['keep', 'keep'])
  assert.equal(apply(repeat).backup, null)
  assert.equal(store.calls.length, calls)
  const changed = definitions.map(d => d.name === 'Daily worktree cleanup' ? { ...d, cron: '0 6 * * *', prompt: d.prompt + '\nNew line.' } : d)
  const update = plan(changed)
  assert.deepEqual(update.map(step => step.action), ['keep', 'update'])
  // An edit in Paseo after the plan, while setup waits for the confirmation, stops the update.
  const edited = store.schedules.get(cleanup.id)
  edited.prompt += '\nEdit during setup.'
  assert.throws(() => apply(update), /changed in Paseo during setup/)
  assert.ok(edited.prompt.endsWith('\nEdit during setup.'))
  edited.prompt = edited.prompt.replace('\nEdit during setup.', '')
  const { backup } = apply(update)
  assert.equal(JSON.parse(fs.readFileSync(path.join(backup, `${cleanup.id}.json`), 'utf8')).cadence.expression, '30 7 * * *')
  assert.equal(store.schedules.get(cleanup.id).cadence.expression, '0 6 * * *')
  assert.ok(store.schedules.get(cleanup.id).prompt.endsWith('\nNew line.'))
  assert.equal(store.schedules.size, 2)
})

test('schedules: an owned schedule that the user renamed or edited, and an unowned or ambiguous one, stay unchanged', t => {
  const f = fixture(t), store = scheduleStore(), definitions = JSON.parse(fs.readFileSync(path.join(__dirname, '../paseo/schedules.json'), 'utf8'))
  const input = { definitions, resources: '/installed', repo: '/checkout' }
  applySchedules({ paseoHome: '/selected/paseo', dataRoot: f.dataRoot, steps: prepareSchedules({ ...input, live: [], owned: {} }) }, store.run)
  const owned = JSON.parse(fs.readFileSync(path.join(f.dataRoot, fs.readdirSync(f.dataRoot).find(n => n.startsWith('paseo-schedules-')))))
  const [weekly, daily] = store.live()
  weekly.name = 'My upstream check'
  daily.prompt += '\nUser edit.'
  const newer = definitions.map(d => ({ ...d, cron: '0 5 * * *' }))
  const edited = prepareSchedules({ ...input, definitions: newer, live: [weekly, daily], owned })
  assert.deepEqual(edited.map(step => [step.action, step.reason]), [['preserve', 'changed in Paseo since the last setup'], ['preserve', 'changed in Paseo since the last setup']])
  // Without a receipt, a schedule with the same name is adopted only if it is identical.
  const [same, other] = store.live()
  other.prompt = 'Human prompt'
  assert.deepEqual(prepareSchedules({ ...input, live: [same, other], owned: {} }).map(step => [step.action, step.id]), [['adopt', same.id], ['preserve', other.id]])
  assert.equal(prepareSchedules({ ...input, live: [same, { ...same, id: 'copy' }], owned: {} })[0].reason, 'several schedules have this name')
  // A paused schedule stays paused and unchanged.
  const paused = store.live().map(s => ({ ...s, status: 'paused' }))
  assert.deepEqual(prepareSchedules({ ...input, definitions: newer, live: paused, owned }).map(step => step.reason), ['paused in Paseo', 'paused in Paseo'])
  // A schedule that the user deleted in Paseo is not created again.
  assert.deepEqual(prepareSchedules({ ...input, live: [], owned }).map(step => step.action), ['preserve', 'preserve'])
  assert.equal(applySchedules({ paseoHome: '/selected/paseo', dataRoot: f.dataRoot, steps: edited }, () => assert.fail('Preserved schedules must not be saved')).backup, null)
})

test('the entry point rejects noninteractive execution before using any native host controls', () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'paseo-setup.cjs')], { encoding: 'utf8' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /trusted human terminal/)
})
