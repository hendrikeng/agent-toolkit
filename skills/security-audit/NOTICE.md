# Attribution

Vendored from [`cloudflare/security-audit-skill`](https://github.com/cloudflare/security-audit-skill),
skill `security-audit`, at revision `b76cf16b6b6b9d386f37ca15dbc8b4d292c9a7f6`
on 2026-12-10.

The upstream skill is MIT licensed. See `LICENSE` in this directory.

## Local changes

- `SKILL.md` frontmatter: `disable-model-invocation: true` and the description prefix "Invoke only when the user explicitly requests it." As a result, the skill loads only on an explicit request (`/security-audit`). The description also drops "or in CI", because the Toolkit rules forbid a workflow in CI.
- `SKILL.md`: the section `Toolkit rules`. It sets who starts agents, the launcher for each script, the sandbox escape, the model, the effort, the approval limits, the output directory, and the clone to audit.
- `toolkit-launch.sh`: a Toolkit file with no upstream. See `Toolkit launcher` below. When you update from upstream, keep the file and the rules in `SKILL.md` that name it. `scripts/check-upstream.test.cjs` fails if `SKILL.md` does not name the file.
- Not copied: the upstream README, the CI files, the `bench/` directory, and all test files.
- Not copied: the pipeline examples (`diff-review/examples/`, `unit-review/examples/`) and the Oh My Pi files (`delegate/omp-audit-reader.md`, `delegate/omp-source.py`). The documents still name these files.
- All other files are unchanged. The scripts copy text from the class files into each prompt. Do not edit those files.

## What the scripts do

The scripts use only built-in Node.js modules. They do not run the code of the audited repository. But the scripts that run `git` can start programs that the configuration of the target checkout names (see below).

- No process and no network: `attack-classes.cjs`, `framework-defaults.cjs`, `org-context.cjs`, `deps/parsers.cjs`, `diff-review/gate.cjs`, `unit-review/merge-units.cjs`, `unit-review/final-report.cjs`, `validate-findings.cjs`, `validate-coverage-ledger.cjs`.
- `git` commands on the target checkout and no network: `advise.cjs`, `unit-review/plan-units.cjs`, `unit-review/cross-unit.cjs`, `diff-review/build-packet.cjs`. `advise.cjs` also makes a temporary directory and removes it. Git reads the `.git/config` file of the target checkout. That file can start programs, for example `core.fsmonitor`. `git status` (in `plan-units.cjs`) can also write the index file of the checkout. For this reason, the Toolkit rules allow only a new clone in the output directory.
- Network: `deps/scan-deps.cjs`. With `--yes`, it sends the names and versions of public packages to `api.osv.dev`. With `--outdated`, `--sizes`, `--fetch-sources`, or `--fetch-package`, it also connects to the package registries, and it unpacks archives with `tar` and `unzip`. Without `--yes`, it sends nothing.
- Agent processes: `delegate/run-agents.cjs`. With `--yes`, it starts one `claude -p` process for each prompt file, 4 at a time by default. Each process gets only the Read, Grep, and Glob tools on the named directories, and no MCP servers. Each process gets the environment of the caller, and the launcher sets that environment. Without `--yes`, it starts nothing.

## Toolkit launcher

Agents run the scripts of this skill outside the sandbox. A command outside the sandbox gets its environment variables, arguments, `PATH`, and working directory from the agent that starts it. `toolkit-launch.sh` sets these values in code, so that the agent cannot change them:

- It runs only `.cjs` scripts inside its own directory. It finds that directory from its real path, not from an environment variable. It refuses an absolute path and a path with `..`.
- It finds `node` and `claude` only in fixed locations: `~/.local/bin`, the default of `fnm` (`~/.local/share/fnm/aliases/default/bin`), `/opt/homebrew/bin`, `/usr/local/bin`, and `/usr/bin`. `~` is the home directory from the user database, not `$HOME`. Each file must be a regular file of the user or of root. It must not be in the working directory or a temporary directory.
- It starts the script with `env -i`. The new environment has `HOME`, `USER`, and `LOGNAME` from the user database, a fixed `PATH`, and `LANG`. It also has `TMPDIR` if that is a directory of the user, and `CLAUDE_CONFIG_DIR` if that is a directory of the user under the home directory and outside the working and temporary directories. Otherwise, the launcher stops. Only these other variables pass, and only when they are set: `ANTHROPIC_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_BASE_URL`, `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX`, `AWS_REGION`, `AWS_PROFILE`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`, `ANTHROPIC_VERTEX_PROJECT_ID`, `CLOUD_ML_REGION`, `GOOGLE_APPLICATION_CREDENTIALS`, `HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY`, and `NODE_EXTRA_CA_CERTS`. `NODE_OPTIONS` and the `GIT_*` variables of the caller never pass.
- It sets `GIT_CONFIG_NOSYSTEM=1` and `GIT_CONFIG_GLOBAL=/dev/null`, and it sets `core.fsmonitor=false` and `core.hooksPath=/dev/null` through `GIT_CONFIG_COUNT`.
- For `delegate/run-agents.cjs`, it adds `--harness claude` and `--launcher "<claude> --safe-mode --setting-sources user"`, and it refuses `--harness`, `--launcher`, and `--command` from the caller. `--safe-mode` turns off hooks, plugins, MCP servers, skills, and `CLAUDE.md` files. `--setting-sources user` skips the project and local settings.
- `--clone <source> <target>` runs `git clone --no-local` with the same environment.
- It runs in `bash -p`, so `bash` ignores `BASH_ENV` and the functions in the environment. It refuses to run through `bash` or `sh`.

`scripts/toolkit-launch.test.cjs` tests the launcher with a hostile environment.

Residual risks:

- The allowlisted variables come from the caller. `ANTHROPIC_BASE_URL`, the proxy variables, and `NODE_EXTRA_CA_CERTS` can send the prompts, with source text of the audited repository, to another server.
- The caller can choose another existing configuration directory of the user under the home directory. `claude` reads the user settings there, for example `apiKeyHelper`, which runs a command. A sandboxed agent cannot write such a directory outside its working directory, but an agent without the sandbox can.
- The launcher does not protect the fixed locations. A program that can write to `~/.local/bin` or the `fnm` directory can replace `node` or `claude`.
- Other version managers, for example `nvm`, are not fixed locations. Install `claude` with its native installer, which writes `~/.local/bin/claude`.
- The Git overrides do not cover each Git setting that can start a program, for example a filter driver. For this reason, the Toolkit rules audit only a new clone.
- The approval of each escaped command must make sure that the command starts the installed launcher. A launcher in a copy of the skill runs the scripts of that copy.

## Output

The skill writes its output outside the repository, to `~/security-audit-skill/<repo>/run-<N>` by default.
The reports list defects that are not corrected. Keep them private.
The unit review and the diff review run no target code.
The six-phase audit runs target code only in an OS sandbox without network access.
If no such sandbox is available, it marks the lead `needs_validation`.
