# Agent Toolkit

One shared skill collection for Codex and Claude Code, in native Paseo or a terminal. You start sessions with the normal provider commands.

The Toolkit has three parts: task skills in `skills/`, a small shared instruction block in `shared/AGENTS.md`, and host guidance in `shared/hosts/`.
It supplies no custom permission engine, provider sandbox, Git wrapper, or executable coding-guidance hook. Instructions guide the model. They do not enforce permissions.

## Which skill when

A skill is a set of instructions that the agent loads for a type of task. Most skills load automatically. A few run only when you call them.

### Automatic: nothing to do

| Skill | What it does |
|---|---|
| Caveman | Short replies to you. Say `normal mode` to stop it. Tool arguments, agent messages, and handoffs use complete sentences. |
| Ponytail | Coding tasks, in full mode: the smallest change that fully solves the task |
| Test Audit | Writing, changing, reviewing, or auditing tests |
| Simple English | Markdown documentation, in Plain mode. Also explicit checks of other technical text. |
| Python, FastAPI, Fastify, Vue, React, Expo | Work in that language or framework. React covers Next.js. Expo covers Expo Router and EAS, not React Native without Expo. |
| Postgres | Work on a PostgreSQL schema, migration, index, or SQL query |
| UI Craft | Frontend UI work: motion, timing, polish, component choice, and UI text |

To call Ponytail or Test Audit yourself, use `/ponytail full` or `$ponytail full`, and `/test-audit` or `$test-audit`.
The native code review is not a skill. It runs only for risky changes, at a commit, push, PR, merge, or ship boundary that you request. See [Reviews](#reviews).

### On request

Call these skills with the provider syntax: `/name` in Claude Code, `$name` in Codex.

| Command | Use when |
|---|---|
| `/ponytail-review` | You want a quality review of one change, commit, or PR |
| `/ponytail-audit` | You want a health check of the whole repository: every few months, or before a big refactor. It also looks for dead code. It reports findings and changes nothing. |
| `/ponytail-debt` | You want a list of the `shortcut:` and older `ponytail:` markers that the code still has |
| `/security-audit` | Before a launch, or after changes to authentication, payment, or permissions. Also for a security review of one change, or a first threat model file. A full audit starts one reader process for each unit of about 12 files, so agree on the scope and the number of agents first. |
| `/ui-audit [mode] <target>` | You want a ranked list of UI problems on a screen. Modes: `all` (default), `data`, `motion`, `mobile`, `a11y`, `text`, `visual`. |
| `/diagnosing-bugs` | A hard bug, a flaky test, a performance regression, or a first fix that failed |
| `/grill-me` | You want the agent to stress-test a plan or a decision with questions until each one has an answer |
| `/database-audit` | You suspect slow queries or want an index and query review of a SQL database. Findings only. It measures only on a disposable test database after you agree. |
| `/api-audit [endpoint or flow]` | An API is slow, or you want to know what breaks under load. It follows each hot request from entry to response. Findings only. It measures only on a local copy after you agree, and only if [k6](#api-audit-and-k6) is installed. |
| `/web-speed-audit [page or flow]` | A page loads or reacts slowly. It measures a local production build with the Playwright of the project and reports findings. Fixes start only after you choose them, and they keep the look of the page. |
| `/ci-audit [workflow]` | CI is slow, often red, expensive, or does not run. It reads all runs of a period, sorts the failures, and measures time, cost, and the local lint and test loop. Findings only. It starts no CI run without your yes. |
| `/react-doctor` | You want a deterministic scan of a React or Next.js project, for example `/react-doctor changed` |
| `/product-readiness [assess\|drive]` | You take a project to real users. `assess` reports the journeys, a launch checklist, and a ranked plan, and changes no code. `drive` executes the approved plan in batches. |

### Simple rule

- Daily work: you do nothing. The automatic skills load.
- Every few months: run `/ponytail-audit`.
- Before real users: run `/product-readiness assess`. It names which audits to run.
- Before a launch: run `/security-audit`.
- Before a release: run `/ui-audit` on the changed screens.
- A slow page: run `/web-speed-audit` first. If a request of the page is slow in the server, its report names `/api-audit`.
- Slow or red CI: run `/ci-audit`. It sends weak tests to `/test-audit`.
- A slow request: run `/api-audit` first. Run `/database-audit` if the report says that the time goes into SQL.

### API Audit and k6

[k6](https://grafana.com/docs/k6/latest/) is an open-source load tool. It is optional. Without it, `/api-audit` reads the code and reports findings without speed numbers.
To measure, install it once with `brew install k6`. The Toolkit installer and the agents do not install it. The skill writes the k6 script, sends load only to `127.0.0.1`, and turns off the usage report of k6.
On request, it also finds the load at which the API breaks and records a CPU profile. The results compare versions on your computer. They do not show the capacity of production.

### UI skills: when to use what

UI Craft loads for each frontend UI task. It sets the rules for motion, timing, polish, and UI text. Before the agent builds a dropdown, dialog, toast, drawer, or similar component, it uses the component that the project has. If the project has none, the agent recommends one library and waits for your approval.
If the project has Storybook, the agent adds or updates the story of each shared component that it changes.

For a polish pass of a whole app, the brief of the Orchestrator says three things. One worker owns the shared components, so parallel workers do not edit the same files. Proposals that you approve in the `/ui-audit` reply are built. A flow that does not make sense comes back to you as a proposal and is not built without your approval.

This table is adapted from the "Common situations" table of `ask-emil`.

| You say | What to do |
|---|---|
| "Build this screen", "animate this", "it stutters", "it does not follow my finger", "what is that bouncy thing called?" | Ask the agent. UI Craft loads. |
| "Which library should I use?" or "I need a toast" | Ask the agent. It recommends one library and waits for approval. |
| "How do the best apps do this?" | Ask the agent. UI Craft researches four to six references and recommends one direction. |
| "Give me a few options" | Ask the agent for two or three versions. The upstream `prototype` skill is not vendored. |
| "Stop making that mistake" | Ask the agent to add the rule to the design documents of the project. The upstream `learn-taste` skill is not vendored. |
| "Polish this screen" or "make the app feel better" | `/ui-audit <screen>`, then reply `fix all + proposals` to also build the motion proposals |
| "Try the worst case" or "the page jumps while it loads" | `/ui-audit data <screen>` |
| "Does this animation feel right?", "it jumps when I click quickly", "too much is moving" | `/ui-audit motion <screen>` |
| "It works in Chrome but feels wrong on my phone" | `/ui-audit mobile <screen>` |
| "Check the accessibility of this screen" | `/ui-audit a11y <screen>`. It runs the accessibility tools of the project and three manual checks. It is not a full accessibility audit. |
| "This screen has too much text" | `/ui-audit text <screen>` |
| "Make it look more finished": radii, borders, colors, icons, dark mode | `/ui-audit visual <screen>` |

## Reviews

Automatic reviews run only when you request a commit, push, PR, merge, or ship boundary. The agent first inspects the change and runs focused deterministic checks.

- A native code review runs for authentication, security, secrets, money, persisted data, schemas, migrations, concurrency, public APIs, installation, upgrades, release machinery, or at least 200 changed non-test, non-documentation lines.
- An unchanged bundle gets one review. After an accepted review fix, the agent runs the affected checks and that review again.
- `reviews:off` stops automatic reviews and `reviews:auto` restores them. Explicit reviews stay available. There are no Git review hooks.

The reviewer matches the provider family of the requesting agent. Other families use Codex. Claude uses `/code-review medium` with `opus`, the newest Opus model. Codex uses `codex exec review` with `gpt-6.1-sol` at medium reasoning. A review takes about 1 to 4 minutes.
The [code review commands](docs/code-review.md) give the exact commands, tool limits, and the pre-push secret scan.
Native reviews replaced AutoReview on 2026-11-14 (8 of 14 known bugs found, against 1).

Findings are advice. The agent verifies each one, fixes confirmed correctness, security, and data-loss problems in scope, and reports the others as follow-ups.
If the reviewer fails, the agent reports it. A switch to another provider needs your explicit authorization. The agent does not retry after a permission denial or rejection.
Codex automatic approval review is separate and can reject reviewer network access.
Normal installation adds an authorization for the normal model requests of the native reviewer to the installed instruction block. `--preserve-permissions` leaves it out. Earlier task-specific transmission blocks stay binding until the user revokes them.

## Install and start

Use Node.js 26, npm, Git, Python 3.11+, and your chosen provider CLIs. The Toolkit does not install or upgrade provider CLIs. Install the official Paseo skills through Paseo.

From a trusted human terminal:

```sh
git clone https://github.com/hendrikeng/agent-toolkit.git
cd agent-toolkit
npm ci --prefix shared --ignore-scripts --no-audit --no-fund
./verify.sh
./install.sh
```

To keep your current provider permissions, use `./install.sh --preserve-permissions`.
The installer refuses noninteractive invocation. Do not run it from an agent to repair the security boundary of that agent.

Normal installation changes the selected `CODEX_HOME` and `CLAUDE_CONFIG_DIR` (normal defaults when not set):

- It copies Git-tracked `skills/` files and the helpers to `~/.local/share/agent-toolkit/resources/`. Discovery symlinks point to these copies, never to the checkout.
- It appends one marked instruction block to each provider instruction file, with review authorization from `shared/review-authorization.md`. Human text stays unchanged.
- Codex keeps workspace file restrictions and gets command network access with automatic approval review.
- It adds Claude `permissions.deny` rules that block reads and edits of secret `.env` files, also with the sandbox off. If `settings.json` does not exist, it creates the file with only these rules. See [Secret .env files](#secret-env-files).
- If Claude `settings.json` has a `sandbox` object, it adds `api.anthropic.com` to `sandbox.network.allowedDomains`, for the headless Claude reviewer. It never turns the sandbox on.
- It backs up each Claude `settings.json` or Codex `config.toml` before it changes it, and restores them if deployment fails.

`--preserve-permissions` skips the permission and network changes. A Claude deny rule for `api.anthropic.com`, Codex named permission profiles, or other Codex filesystem modes stop normal installation. Use `--preserve-permissions` or reconcile them first.

Source edits do not deploy until a human installs again. Add `~/.local/bin` to `PATH` for the helpers. Restart old sessions, then run `codex` or `claude`.

### Provider discovery

| Provider | Task skill discovery | Small global guidance |
|---|---|---|
| Codex | `~/.agents/skills/<name>` | `$CODEX_HOME/AGENTS.md`, default `~/.codex/AGENTS.md` |
| Claude Code | `$CLAUDE_CONFIG_DIR/skills/<name>`, default `~/.claude/skills` | `$CLAUDE_CONFIG_DIR/CLAUDE.md`, default `~/.claude/CLAUDE.md` |

The installer honors `CODEX_HOME`, `CLAUDE_CONFIG_DIR`, and `PASEO_HOME`, and also adds guidance to existing `~/.codex-accounts/*/` homes.
It stops if `AGENTS.override.md` would hide the Codex block. Install with the same overrides that you use to start a provider. Each home keeps its own links and records.
Codex CLI account selection is independent, for example `CODEX_HOME="$HOME/.codex-accounts/work" codex`. Run installation again after you create a new account home.

The [shared block](shared/AGENTS.md) loads through these native instruction files. It tells the agent which skills to load, and sets review gates, database-test precautions, and host guidance. The agent reads a full `SKILL.md` only when the task needs it.

## Native Paseo

Install the Toolkit on the machine and user account that run the Paseo daemon.
The startup block must reach the provider homes that Paseo uses. Inspect the overrides before installation:

```sh
printenv CODEX_HOME CLAUDE_CONFIG_DIR PASEO_HOME
```

Host guidance comes from the ownership context of the session, not from installed binaries. If the owner is unclear, the agent asks before delegation, browser control, handoff, or cleanup. A resumed session keeps its owner.
The [Paseo worktree guide](docs/paseo-worktrees.md) covers project setup, cross-repository workers, previews, service pairs, and cleanup.

### Profiles and setup

After installation, run `./setup-paseo.sh` on the daemon machine with the intended local `PASEO_HOME`.

It adds up to six missing presets for each provider family. Select an account alias and a permission mode, or enter `-` to skip a family. Customized profiles stay unchanged, and private backups protect recovery. If a Toolkit profile still has an earlier preset model and the preset effort, setup moves it to the current model.
It also offers:

- A default-off System Prompt context (`daemon.appendSystemPrompt`). It points to the [role guidance](shared/hosts/paseo-roles.md) and makes primary sessions Orchestrator by default. Without it, name the role in the first prompt.
- The [Paseo tool trust](#paseo-tool-trust) plugin. The question defaults to no.
- The [Toolkit schedules](#scheduled-jobs). The question defaults to no.

Create only the profiles that you use. In Paseo, select Codex Auto-review mode to keep automatic approval review.

| Profile | Model | Thinking | Planning control | When to use |
|---|---|---|---|---|
| Toolkit Med - Codex Orchestrator | `gpt-6.1-sol` | Medium | `plan_mode: false` | Primary session |
| Toolkit High - Codex Orchestrator | `gpt-6.1-sol` | High | `plan_mode: false` | Hard primary work |
| Toolkit Med - Claude Orchestrator | `claude-opus-5-6` | Medium | Existing non-`plan` mode | Primary session |
| Toolkit High - Codex Planner | `gpt-6.1-sol` | High | `plan_mode: true` | Substantial plan for later approval |
| Toolkit High - Claude Fable Planner | `claude-fable-5-2` | High | Native `plan` mode | Substantial plan for later approval |
| Toolkit Med - Codex Worker | `gpt-6.1-sol` | Medium | `plan_mode: false` | Bounded implementation and verification |
| Toolkit Med - Claude Worker | `claude-opus-5-6` | Medium | Existing non-`plan` mode | Bounded implementation and verification |
| Toolkit Med - Codex UI Worker | `gpt-6.1-sol` | Medium | `plan_mode: false` | Frontend, accessibility, and visual checks |
| Toolkit Med - Claude UI Worker | `claude-opus-5-6` | Medium | Existing non-`plan` mode | Frontend, accessibility, and visual checks |
| Toolkit Med - Codex Adviser | `gpt-6.1-sol` | Medium | `plan_mode: false` | Second opinion on a bounded question |
| Toolkit Med - Claude Adviser | `claude-opus-5-6` | Medium | Existing non-`plan` mode | Second opinion on a bounded question |
| Toolkit High - Claude Fable Adviser | `claude-fable-5-2` | High | Existing non-`plan` mode | Hard decisions that the Opus Orchestrator consults |

Medium is the routine default. Select High before a difficult assignment. Fable 5.2 costs two times more per API token than Opus 5.6.
The Opus Orchestrator consults the Fable Adviser for hard decisions, after the advisor strategy of Anthropic. The built-in `/advisor fable` tool is optional per session. See the [profile guide](docs/paseo-profiles.md#fable).
To make Opus the default for native subagents, set `CLAUDE_CODE_SUBAGENT_MODEL` to `claude-opus-5-6` in the `env` block of the Claude `settings.json`.

Workers use the provider family and account alias of the Orchestrator unless the user requests another.
A profile name does not set permissions, and native Plan mode is not a read-only sandbox. Verify effective settings in a fresh session.
The [profile guide](docs/paseo-profiles.md) gives the steps to create and update profiles, and notes on effort and Fable. The [role instructions](shared/hosts/paseo-roles.md) give the text for each role. The [canonical presets](shared/hosts/paseo-profiles.json) supply the values.

### Scheduled jobs

`./setup-paseo.sh` offers to create the Paseo schedules in [`paseo/schedules.json`](paseo/schedules.json). The question defaults to no.

| Schedule | When (Berlin time) | What it does |
|---|---|---|
| Weekly upstream skill check | Monday 08:00 | An adviser runs the [upstream check](#upstream-check) and recommends updates. It keeps its workspace. |
| Daily worktree cleanup | Every day 07:30 | An adviser runs `agent-worktree-gc --apply` and reports what it removed and the worktrees that need your decision. Paseo archives the run afterwards. |

Setup records the ID of each schedule that it creates in `~/.local/share/agent-toolkit/paseo-schedules-<hash>.json`. It updates the prompt and cadence of such a schedule when the file changes. Before an update, it saves the previous schedule in a private backup.
If you rename, edit, or delete a schedule in Paseo, setup does not change or create it again. If an existing schedule has the same name and is identical, setup takes ownership of it. If it differs, setup leaves it unchanged. Setup never deletes a schedule.

### Paseo tool trust

The `agent-toolkit-paseo-tool-trust` plugin is trusted, unsandboxed code. Setup installs it through the native CLI and enables the global Paseo plugin switch.
It approves only these Paseo MCP tools, for Codex and Claude:

- The `list_*` tools, `get_agent_status`, `get_agent_activity`, `inspect_provider`, `inspect_schedule`, and `schedule_logs`.
- `cancel_agent` and `archive_agent` (a soft delete).
- `create_workspace` and `rename_workspace`.

For Claude, it also approves `create_agent`, `update_agent`, and `set_agent_mode` when the call names a safe mode. No mode, `bypassPermissions`, `full-access`, or an unknown mode gets a prompt. For Codex, these three tools always prompt.
For Claude, it also approves `Edit`, `Write`, and `MultiEdit` on a Markdown auto-memory note of the own project of the agent: `<root>/projects/<project>/memory/<note>.md`.
`<root>` is `~/.claude` or `~/.paseo/zerosub/homes/<home>`. `<project>` is the Claude Code name for the agent working directory, for example `-Users-me-Code-app` for `/Users/me/Code/app`.
For an agent in a Paseo worktree, `<project>` can also be the name for the project root in the Paseo project registry. Claude Code keeps worktree memory under the main checkout.
The agent must be in a mode that allows edits, not plan mode. The path must contain no symlink, except a Paseo home `projects` link to `~/.claude/projects`. An existing note must be a regular file with one link.
All other tools and approvals stay unchanged, including `send_agent_prompt`, terminal and browser tools, `kill_agent`, and `archive_workspace`.

The plugin logs each request that it does not approve to `~/.local/share/agent-toolkit/permission-log.jsonl`. It sets the log to mode 0600 and its directory to mode 0700.
Each line has the time, agent ID, provider, tool name, kind, and a short summary.
For file tools, the summary is the directory and the file extension, for example `/repo/src/*.ts`, never the file name. For shell commands, it is the program name, plus the subcommand for known tools such as `git push` or `npx playwright`. A command that starts with a quoted assignment is logged as `(unparsed)`.
MCP tools have no summary. The log does not contain command arguments, file contents, or edit strings.
When the log is larger than 1 MB, the plugin moves it to `permission-log.1.jsonl` and starts a new log.
To count the prompts by tool and by directory or command name, use this command:

```bash
jq -r '"\(.tool)\t\(.summary // "-" | split(" ")[0] | sub("/[^/]*$"; "/*"))"' ~/.local/share/agent-toolkit/permission-log.jsonl | sort | uniq -c | sort -rn | head -20
```

Verify `running` status with `paseo plugin ls`. Disable it with `paseo plugin disable agent-toolkit-paseo-tool-trust`.

### Other Paseo plugins

The Toolkit does not install these plugins. Install, update, and remove them in the Paseo app. Plugins run as trusted, unsandboxed code. This list was checked on 2026-12-18 with Paseo 0.21.

| Plugin | Use | Settings |
|---|---|---|
| `kapybara-org/zerosub` | Several Claude and Codex accounts. It switches the account at a usage limit and continues the agent. | Keep `autoSwitch` and `autoContinue` on. Keep `forkOtherProvider`, `paidApiFallback`, `useCredits`, and `autoRedeem` off, because they change the provider or spend money. |
| `nightwatcher314/tree-sidebar` | A sidebar view of every agent, with subagents under their parent across worktrees and repositories | Select it in Settings > Sidebar > Sidebar view. Settings for an Orchestrator with many workers: density compact, two-line rows, full worktree badges, Collapse subagents on with Keep active visible when collapsed on (only running, waiting, and failed workers show), Max running rows 6, Max visible sessions 8, Project sort by last activity, Session sort by last prompt (the last-activity session sort has an open bug), shells as chips, older sessions folded after 3 days in all projects, hover actions pin, rename, copy reference, copy path, and archive. The settings are in `~/.paseo/plugin-settings/tree-sidebar/sidebar.json`. The Toolkit installer does not change them. |
| `babo-jeonguk/usage-auto-resume` | Continues an agent when its usage limit resets, for the case where every account is out | Claude on. Codex off while Codex is paused. Background agents off. Labs overload retry off. Default continue message. Keep the Mac awake. |
| `omercnet/fresh-worktrees` | A badge on each worktree that is behind its base | Defaults |
| `omercnet/pr-radar` | Pull requests in four groups. It sends a prompt to an agent only when you click. | Notifications off, or it polls GitHub every 2 minutes |
| `moyf/sidechat` | Side questions with `/btw` while the main agent works | Use `/btw` only. `/side` can edit files in the same workspace. Turn on idle auto-archive (30 minutes) so old side threads do not pile up. |

Do not install these:

- `omercnet/agent-crew`: Tree Sidebar and the Paseo subagents track cover it.
- `finly/sidebar-plus`: its rows are workspaces, not agents.
- `tomgrin10/follow-up`: it adds hooks to the Claude and Codex settings, adds its own PR instructions to agents, and starts agent turns that push fixes without the Orchestrator.
- `nickmaglowsch/auto-handoff`: it clears a Claude agent in place, also an Orchestrator with running workers. Use `paseo-handoff` instead.
- Plugins that change the provider or model on their own, such as `hibyezero/continuity-plus`.

## Permissions and sandbox

Recommended setup: run sessions in auto mode (the Toolkit profiles use it), with the Claude sandbox off.
In auto mode, the auto-mode classifier reviews each shell command before it runs, and Claude Code never auto-approves `rm` or `rmdir` on critical paths such as the home folder.
Auto mode asks the user only for protected paths, ask rules, and explicit questions. The Paseo tool-trust plugin approves the own memory notes of agents, and its permission log shows what still asks.
Do not use `bypassPermissions` mode for unattended work. It skips the classifier.
The sandbox is optional. On macOS it blocks Chromium, SSH keys, and database drivers that cannot use its proxy, so these commands need the escape each time.
Keep a backup of the machine, such as Time Machine, because neither mode is an OS boundary without the sandbox.

The installer keeps existing provider and host permissions and rules. It adds the `.env` deny rules below, but no workspace scope, other credential denies, or Git guards. Approval prompts are not an OS sandbox.
To use the optional sandbox, the [Claude sandbox guide](docs/claude-sandbox.md) gives settings that keep Git, `gh`, package managers, and tests working.
`scripts/apply-claude-sandbox.sh` applies them from a trusted human terminal. Use `--off` to turn the sandbox off, and `--restore <backup>` to restore a backup.
The script also adds rules that apply with the sandbox off: deny rules for force pushes and permanent deletes, and ask rules for `ssh`, `scp`, and `rsync` to production servers.
With the sandbox on, a blocked command can be retried once outside it, with classifier review in auto mode, and `denyWrite` protects the helpers and shell startup files.

### Secret .env files

Normal installation adds these rules to `permissions.deny` in Claude `settings.json`. `--preserve-permissions` skips them.

```text
Read(//**/.env)   Read(//**/.env.local)   Read(//**/.env.*.local)   Read(//**/.env.development)
Read(//**/.env.production)   Read(//**/.env.staging)   Read(//**/.env.test)   Read(//**/.env.preview)
```

Each rule also has an `Edit(...)` form. The `//` prefix anchors a rule at the file system root, so it matches these files in every folder.
A rule with only `**/` matches below the working directory of the session only.
`.env.example`, `.env.sample`, and `.env.template` stay readable. The installer adds only missing rules and keeps your rules.

The rules stop the file tools of Claude and the shell file commands that Claude Code recognizes, such as `cat`, `head`, and `sed`, and redirections.
They do not stop a program that opens the file itself, for example an app or a test that loads its own `.env` at runtime.
The rules apply to Claude only. Codex can deny reads only in a named permission profile (`default_permissions`), which cannot be combined with the `sandbox_mode` setting that the installer writes.

### Local configuration

Personal values stay out of this repository. Put them in `~/.config/agent-toolkit/local.env`, one `KEY=value` line each, with mode `0600`.
The scripts read the file as data and never run it, with `shared/local-config.sh` and the same rules in `agent-stop`.
The first line for a key wins. Quotes around a value are optional. Use a separate line for each comment.
A variable in the environment overrides the file, except `TOOLKIT_PROJECT_ROOTS`, which comes only from the file.
A project root must be an absolute path or a `~/` path. The scripts ignore `/`, the home folder, paths with `.` or `..` parts, and glob characters, and print a warning.
`agent-stop` ignores the whole file if it is a symlink, if it or its folder belongs to another user, or if a group or other users can write it.
The installer also adds the deny rule `Edit(~/.config/agent-toolkit/**)`, because `agent-stop` and the sandbox script trust this file.

```sh
# Servers that agents reach with ssh, scp, and rsync. Each server that is not staging gets ask rules.
SANDBOX_SSH_SERVERS="ops@prod.example.com ops@staging.example.com"
SANDBOX_SSH_STAGING="ops@staging.example.com"
# Domains added to the sandbox allowedDomains.
SANDBOX_EXTRA_DOMAINS="*.example.app"
# Project roots that the sandbox can write and where agent-stop can stop processes. Default: ~/Code.
TOOLKIT_PROJECT_ROOTS="~/Code/paseo-worktrees ~/Code/app"
```

After a change, run `scripts/apply-claude-sandbox.sh` again. `agent-stop` reads the file at each call.
The script replaces the `allowWrite` entries at or below `~/Code` with the configured roots. It keeps other entries.
If you remove a root outside `~/Code` from the file, also remove it from `sandbox.filesystem.allowWrite` yourself.

## Helper commands

Agents call the helpers by full path, for example `/Users/<name>/.local/bin/pg-test start`, as a separate call. With the Claude sandbox on, it blocks `pg-test start`, `agent-stop`, and `agent-awake`, and the agent retries the call with the reviewed escape.

| Command | What it does |
|---|---|
| `agent-awake`, `agent-sleep` | Keep the Mac awake during agent work, and release it. Aliases: `paseo-awake`, `paseo-sleep`. |
| `agent-display-off` | Turn off the displays after three seconds |
| `agent-heavy -- <command>` | Run a heavy check in a machine-wide slot |
| `agent-stop <pid>`, `agent-stop --port <port>` | Stop a server from an earlier call |
| `agent-worktree-gc [--apply]` | Report linked Git worktrees, and remove the safe ones |
| `pg-test` | Create and remove disposable PostgreSQL 18 databases |
| `paseo-service` | Record cross-workspace service pairs |

### Keep the Mac awake

`agent-awake --status` shows the hold. `agent-awake` installs the LaunchAgent `~/Library/LaunchAgents/com.agent-toolkit.awake.plist`, which runs `caffeinate -i` until `agent-sleep` removes it, also across restarts. The screen can still turn off.
`agent-display-off` does not change the sleep settings or the hold.

### Heavy local checks

`agent-heavy` is a machine-wide semaphore for typechecks, linters, test suites, and builds, for example `agent-heavy -- pnpm run typecheck`.
It waits for a free slot without a time limit, then returns the exit code of the command. While it waits, it prints the slot holders to stderr every 30 seconds. If it cannot lock a slot, it warns and runs the command directly.

| Variable | Effect |
|---|---|
| `AGENT_HEAVY=0` | Run the command directly, without a slot. |
| `AGENT_HEAVY_SLOTS` | Number of slots. Default: the smaller of memory / 20 GiB and CPU count / 6, minimum 1. |
| `AGENT_HEAVY_DIR` | Lock directory. Default `$(getconf DARWIN_USER_TEMP_DIR)agent-heavy` on macOS, `${XDG_RUNTIME_DIR:-/tmp}/agent-heavy-<uid>` on Linux. |
| `AGENT_HEAVY_HELD` | Set to `1` for the command, so nested calls run directly. |
| `AGENT_HEAVY_WORKERS` | Set to CPU count / slots, minimum 1, to limit test runner workers. |

Do not add `agent-heavy` to `excludedCommands`, because it runs any command.

### Stop background processes

With the Claude sandbox on, the sandbox blocks the signals of `agent-stop`, so run `agent-stop` through the escape. See [the sandbox guide](docs/claude-sandbox.md#stop-background-processes).

### Remove old worktrees

`agent-worktree-gc` scans the Git repositories below the project roots (see [Local configuration](#local-configuration)) and below `worktrees.root` in `~/.paseo/config.json`.
It prints one table row for each linked worktree, including `.claude/worktrees/*`, and one row for each main checkout. Without `--apply`, it changes nothing.

A linked worktree is safe to remove only if all of these conditions are true:

- Its branch is merged. Its commit is in `origin/HEAD`, `origin/main`, `origin/master`, `origin/dev`, or `origin/develop`, or `gh pr list --head <branch>` shows a merged PR for the same commit. A closed PR that was not merged does not count. The PR condition also finds squash merges.
- It has no changes, no untracked files, and no files marked `skip-worktree` or `assume-unchanged`. Ignored files do not count.
- It contains no other worktree, such as `.claude/worktrees/*` of a worker.
- No process has its working directory inside it (`lsof`), and no active Paseo agent or workspace uses it.
- Its last commit and its creation are more than 24 hours old.

The helper never changes worktrees in the temporary directory, detached or locked worktrees, dirty worktrees, or worktrees whose path or Git record is missing. It only reports them.
With `--apply`, it runs `git fetch --prune` in each repository. Then it archives the Paseo workspaces of each safe worktree with `paseo workspace archive`, and Paseo removes its own worktrees.
It removes other safe worktrees with `git worktree remove` without `--force`, and runs `git worktree prune` in those repositories. It skips the prune in a repository that has a worktree with a missing path or a broken Git record, because the prune would delete that record.
It also fast-forwards each clean main checkout to its upstream with `git merge --ff-only`, if no process and no active Paseo agent use the checkout. It never deletes a branch.
If `lsof` or the Paseo CLI gives no answer, or `~/.paseo` exists but the `paseo` CLI is missing, the helper stops and changes nothing.
It does not fast-forward a checkout if the upstream adds a file at the path of a local ignored file.

### Disposable PostgreSQL

From a human terminal:

```sh
pg-test start
pg-test start-migration
pg-test start-admin
pg-test start --set max_connections=200
pg-test start-migration --build-template
pg-test save-template <id> <key>
pg-test start-migration --template <key>
pg-test list
pg-test list --text
pg-test status <id>
pg-test stop <id>
pg-test gc
```

All start modes create PostgreSQL 18 fixtures with IDs `pg18-…`. Homebrew PostgreSQL 18 must be installed. The helper never installs a server or targets an existing database.

| Profile | Fixture role permissions |
|---|---|
| `start` | Restricted `toolkit_test` database owner, no role creation or RLS bypass |
| `start-migration` | Same owner with `CREATEROLE`, without `BYPASSRLS` |
| `start-admin` | Same owner with `CREATEROLE` and `BYPASSRLS` |

Database Audit and API Audit use `pg-test start` for PostgreSQL measurements.
Roles are never superusers. Use the returned URL only in the test process. Files stay under the temporary directory of the session, so use the same root for `status` and `stop`.
`stop` removes the database files, socket, and log, and is safe to repeat. Before each start, `pg-test` cleans its own root: it stops fixtures whose recorded owner process ended, releases stopped fixtures, removes old records, and removes empty fixture directories that are older than two hours. It never stops a running fixture without an owner. `gc` stops ownerless fixtures after two hours. Only a human terminal runs `gc`, so run it from time to time, for example weekly.

Each fixture records its owner process: the PID and the start time of that process. A reused PID thus never counts as the owner.

- By default, the owner is the nearest `claude` or `codex` process above the caller. The fixture stays until that process ends. A resumed agent session has a new process, so it starts a new fixture.
- If a test harness sets `PG_TEST_OWNER_PID` to its own PID, that process is the owner. The next start then removes the fixture of a killed test run. Set it in each harness that calls `pg-test`, for example `env: { ...process.env, PG_TEST_OWNER_PID: String(process.pid) }`.
- If neither applies, the owner is unknown, and only `stop` or `gc` stops the fixture.

`list` prints JSON for the fixtures in all known roots, and `list --text` prints a table. It shows the ID, status, owner state (`alive`, `dead`, or `unknown`), agent ID, directory, start time, age, port, profile, and the program that started the fixture. It changes nothing and leaves out stopped fixtures. Records keep only the program and its script path, because other arguments can contain credentials.
The agent ID is the `CLAUDE_CODE_SESSION_ID` or `CODEX_THREAD_ID` of the nearest agent process. The JSON also shows `PASEO_AGENT_ID`, which nested agents share.

Clusters start with `max_locks_per_transaction = 256`. To change a server setting, add `--set name=value` to a start command, once for each setting. `pg-test` accepts only a fixed list of resource and planner settings. If you use another name, the error shows the list. Settings that name a command, library, file, or address stay blocked, because `pg-test` runs outside the agent sandbox. Statement logging stays blocked, because the log would contain the fixture password. For timeouts, use `SET` in the client.
A template is a prepared data folder. It saves time when many tests start their own server and each one runs the same migrations.

1. Start a server with `--build-template`, and run the migrations on its URL.
2. Run `pg-test save-template <id> <key>`. This stops the server and saves its data folder. The key is 16 to 64 hexadecimal characters. Use a hash of everything that changes the schema or the first rows.
3. Start each test server with `--template <key>` and the same profile. It gets a copy with its own port and password.

If no template exists for the key, the profile, and the installed PostgreSQL version, the start ends with exit code 3. A template keeps no server setting, so repeat each `--set` option. A template expires when nobody used it for 23 hours, and a later start removes it.
If two builds save the same key, the first one stays, and the second one reports `already exists`.
Templates and the running copies are in `~/.local/state/agent-toolkit/pg-templates`, not in the temporary directory. The agent sandbox cannot write there, so it cannot change a template. Do not add this directory to `allowWrite`.
All your sessions and projects share the templates, so each agent that can run `pg-test` can also save one. The key prevents an old schema. It does not protect against a harmful agent.
The [guide for database tests](skills/test-audit/references/database-tests.md) says when a template helps.

macOS allows 128 System V shared memory IDs by default, and each running cluster uses one. If none is free, the error shows the count.
If PostgreSQL reports denied shared-memory initialization, use the native approval path or a trusted human terminal.

### Paseo services

`paseo-service` records cross-workspace service pairs and resolves current ports when the consumer starts. See [service pairs](docs/paseo-worktrees.md#pair-services-across-repositories).

## Backups and update

To update from a trusted human terminal:

```sh
cd ~/agent-toolkit
./update.sh
```

The script needs a clean checkout. It fast-forwards from its upstream, runs checks, and installs copies. It does not update official host skills, provider CLIs, or user packages. The Toolkit never updates itself at startup.

`update.sh` has no `--preserve-permissions` option. To keep current provider permissions, use:

```sh
cd ~/agent-toolkit
git pull --ff-only --no-tags
npm ci --prefix shared --ignore-scripts --no-audit --no-fund
./verify.sh
./install.sh --preserve-permissions
```

Then run `./setup-paseo.sh` for profile changes (see [profile updates](docs/paseo-profiles.md#updates-and-customization)) and start fresh sessions.

### Preflight and conflicts

Stop active providers before installation. A read-only preflight stops before deployment when a resource, instruction block, or active Ponytail plugin has unclear ownership.
Do not clear a directory or the receipt to resolve a conflict. There is no blanket uninstall command.

If preflight names an active Ponytail registration, back up the file and disable only that registration. For the default Claude configuration:

```sh
cp -p ~/.claude/settings.json \
  ~/.claude/settings.json.before-toolkit-$(date +%Y%m%d-%H%M%S)
claude plugin disable ponytail@ponytail --scope user
```

For a custom `CLAUDE_CONFIG_DIR`, use the same override. For Codex, back up the `config.toml` named in the error and change only the existing registration:

```toml
[plugins."ponytail@ponytail"]
enabled = false
```

### Backups

Replaced configuration and instruction files go to `~/.local/share/agent-toolkit/backups/`. Keep them private. Restore single compared files, not a whole global configuration.
A crash or an existing lock needs manual inspection.

### Pins

| Resource | Pin |
|---|---|
| Ponytail skill family (four skills) | Upstream v5.4.0, revision `4b36f09c2754e7663f93afe1ee8b79b684e59356`, vendored without hooks. Local changes are in each `NOTICE.md`. |
| React | [`vercel-labs/agent-skills`](https://github.com/vercel-labs/agent-skills) `react-best-practices` at revision `18e8440f8e9eebe072fe1617bf19af957e942a97`, MIT, automatic for React and Next.js work. Local changes are in `skills/react/NOTICE.md`. |
| React Doctor | `npx react-doctor@0.9.23`, manual only |
| Security Audit | [`cloudflare/security-audit-skill`](https://github.com/cloudflare/security-audit-skill) revision `ff8913ca900023b4b50b7d0db54fb9c321d7d29f`, MIT, manual only. Its scripts start agent processes and use the network only after your approval. Local changes are in `skills/security-audit/NOTICE.md`. |
| Grill Me, Diagnosing Bugs | [`mattpocock/skills`](https://github.com/mattpocock/skills): Grill Me at revision `de544d8daf3a6da0c6e55fee8b0c136bef0b1b8e`, Diagnosing Bugs at revision `9169c92c5e536f285f006f878095963b4afc675e`, MIT, manual only |
| UI Craft, UI Audit | [`emilkowalski/skills`](https://github.com/emilkowalski/skills) revision `82d613b20ae1ef6e8c1951232d8f8edabf784f95`, MIT, UI Craft automatic (with library choice from `pick-ui-library`), UI Audit manual only. Local changes are in each `NOTICE.md`. |
| Caveman | [`JuliusBrussee/caveman`](https://github.com/JuliusBrussee/caveman) revision `b4ee71d557d96e3cbc14f88fa6e953a1362865f5`, Apache-2.0, automatic for replies to the user |
| Simple English | [`AminBlg/SimpleEnglish`](https://github.com/AminBlg/SimpleEnglish) version 3.0.2, revision `01c43f690f33631d788e0af3055c1c07d5974128`, MIT, automatic for Markdown documentation |
| Test Audit | [`openclaw/openclaw`](https://github.com/openclaw/openclaw) `.agents/skills/test-audit`, reviewed at revision `827a4056b6d7c3c321469d9398a5b5335d149c11`, MIT, automatic for test work |
| FastAPI | [`fastapi/fastapi`](https://github.com/fastapi/fastapi) official skill at revision `df8fb40fe519ee7af37c7cec6bb3d0638106111e`, MIT, automatic for FastAPI work |
| Fastify | [`mcollina/skills`](https://github.com/mcollina/skills) `fastify`, reviewed at revision `c75d70dbfbe991d8cec42aeda0b64ff14fbb9ac7`, MIT, automatic for Fastify work |
| Vue | [`vuejs-ai/skills`](https://github.com/vuejs-ai/skills) `vue-best-practices` at revision `198f0cd8f7f9c0a3d9b566ccc16de6677519ee78`, MIT, automatic for Vue work. Local changes, including the Vue 2 guard, are in `skills/vue/NOTICE.md`. |
| Expo | [`expo/skills`](https://github.com/expo/skills) plugin `expo` 1.17.11 at revision `759923e0f388dbdab41d014a47fbf87a74bf6621`, MIT, automatic for Expo work. 13 of 23 skills: `expo-overview` adapted into `SKILL.md`, and 12 others as reference guides. `skills/expo/NOTICE.md` lists the kept and dropped skills. |
| Postgres | Toolkit-owned skill. Its 12 reference files come from [`supabase/agent-skills`](https://github.com/supabase/agent-skills) `supabase-postgres-best-practices` at revision `c9be0e931b7930f7d02126d04774d904c381e7d7`, MIT, automatic for PostgreSQL schema, migration, and SQL work. Local changes are in `skills/postgres/NOTICE.md`. |
| Storybook, Playwright | Not vendored. The agent reads the guidance that the installed package ships: `storybook skills` and `playwright-core/lib/tools/skills`. |
| UI text rules, Database Audit, Ponytail Audit additions | Ideas from prompts by Kitze on [spellbook.to](https://spellbook.to), restated in Toolkit words. Not vendored and not tracked. |
| API Audit, Web Speed Audit, UI test patterns in Test Audit | Toolkit-owned. The ideas come from shared prompts, for example "Make this API as fast as it can honestly go", and are restated in Toolkit words. The load method follows the [k6 documentation](https://grafana.com/docs/k6/latest/). Not vendored and not tracked. |
| CI Audit | Toolkit-owned. Parts are adapted from [`vincentkoc/vstack`](https://github.com/vincentkoc/vstack) `tune-ci` at revision `37f72b1cdffcfad1b6f13dd414af6ff7ab4cf662`, MIT, manual only. Other ideas come from shared prompts and are restated in Toolkit words. See `skills/ci-audit/NOTICE.md`. |
| uv and Ruff rules in Python | Facts from [`astral-sh/agent-plugins`](https://github.com/astral-sh/agent-plugins) at revision `5909ea5a409ca1c5cd089c5129fcd0c3467cf67f`, Apache-2.0 or MIT, restated in Toolkit words. Not vendored and not tracked. |
| Installer configuration parsers | `smol-toml@1.9.0`, `jsonc-parser@3.3.1`, locked in `shared/` |

Each vendored skill keeps its license and `NOTICE.md` beside the skill. The Toolkit-owned skills and files (`python`, `database-audit`, `api-audit`, `web-speed-audit`, `product-readiness`, `ponytail-audit/toolkit-additions.md`, `test-audit/toolkit-additions.md`, and `test-audit/references/database-tests.md`) have no upstream. The `postgres` and `ci-audit` skills are Toolkit-owned too, but the `postgres` reference files and parts of `ci-audit` have an upstream. Change pins in source and in `scripts/upstream.json`, run the checks, then install again.

### Upstream check

To see upstream changes since each pin, run `node scripts/check-upstream.cjs`. Add `--json` for machine-readable output. It uses your `gh` and `npm` logins and changes no files.
A skill has changes when the Git object SHA of one of its upstream paths differs between the pin and the current upstream commit.

| Exit code | Meaning |
|---|---|
| 0 | No changes, or changes only in entries with a `deferred` reason in `scripts/upstream.json` |
| 1 | At least one other skill has upstream changes |
| 2 | At least one check failed |

Each vendored copy has local changes, so you update a skill by hand. When you change a pin in a `NOTICE.md` file, change `scripts/upstream.json` in the same commit. `./verify.sh` fails when the two files differ.
A Paseo schedule, "Weekly upstream skill check", runs this check every Monday at 08:00 Berlin time. If a skill changed, an adviser reads the diff and recommends update, port one part, or skip. It also lists new skills in `emilkowalski/skills` and `mattpocock/skills`. It fast-forwards a clean checkout with `git pull --ff-only` and changes nothing else. Its definition is in `paseo/schedules.json` (see [Scheduled jobs](#scheduled-jobs)).
From `emilkowalski/skills`, UI Craft and UI Audit include 17 of 23 skills, and the UI usage table above adapts `ask-emil`. `skills/ui-craft/NOTICE.md` lists the six skills that are not vendored and the reasons.

## Verification and limits

Run `./verify.sh`.
Fixture checks cover installation, preservation of settings and accounts, Paseo setup, refusal of unclear ownership, backups, and PostgreSQL lifecycle. They substitute downloads, PostgreSQL processes, and Paseo persistence.
They do not prove a provider security boundary, model adherence, a live review, live Paseo CLI support, or real Docker and PostgreSQL startup. Use [Toolkit acceptance](docs/toolkit-acceptance.md) in fresh sessions for these.
`~/Code/.agent-toolkit-scratch` is a legacy location. Nothing writes to it now. Remove it from a human terminal after `pg-test gc`.

## Layout

| Path | Contents |
|---|---|
| `skills/` | Shared skill collection |
| `shared/AGENTS.md`, `shared/hosts/` | Startup guidance and Paseo instructions |
| `shared/install.cjs` | Installation |
| `setup-paseo.sh`, `shared/paseo-setup.cjs` | Paseo profile, System Prompt, tool trust, and schedule setup |
| `paseo/schedules.json` | Toolkit Paseo schedules |
| `paseo/tool-trust/` | Paseo tool trust plugin |
| `shared/postgres/` | PostgreSQL helpers |
| `shared/agent-heavy.pl`, `shared/agent-stop.pl`, `shared/agent-worktree-gc.cjs` | Heavy-check limit, background process stop, and worktree cleanup |
| `docs/` | Sandbox, code review, Paseo profile, worktree, and acceptance guides |
