# Attribution

Vendored from [`cloudflare/security-audit-skill`](https://github.com/cloudflare/security-audit-skill),
skill `security-audit`, at revision `b76cf16b6b6b9d386f37ca15dbc8b4d292c9a7f6`
on 2026-12-10.

The upstream skill is MIT licensed. See `LICENSE` in this directory.

## Local changes

- `SKILL.md` frontmatter: `disable-model-invocation: true` and the description prefix "Invoke only when the user explicitly requests it." As a result, the skill loads only on an explicit request (`/security-audit`). The description also drops "or in CI", because the Toolkit rules forbid a workflow in CI.
- `SKILL.md`: the section `Toolkit rules`. It sets who starts agents, the handling in the sandbox, the model, the effort, the approval limits, the output directory, and the clone to audit.
- Not copied: the upstream README, the CI files, the `bench/` directory, and all test files.
- Not copied: the pipeline examples (`diff-review/examples/`, `unit-review/examples/`) and the Oh My Pi files (`delegate/omp-audit-reader.md`, `delegate/omp-source.py`). The documents still name these files.
- All other files are unchanged. The scripts copy text from the class files into each prompt. Do not edit those files.

## What the scripts do

The scripts use only built-in Node.js modules. They do not run the code of the audited repository. But the scripts that run `git` can start programs that the configuration of the target checkout names (see below).

- No process and no network: `attack-classes.cjs`, `framework-defaults.cjs`, `org-context.cjs`, `deps/parsers.cjs`, `diff-review/gate.cjs`, `unit-review/merge-units.cjs`, `unit-review/final-report.cjs`, `validate-findings.cjs`, `validate-coverage-ledger.cjs`.
- `git` commands on the target checkout and no network: `advise.cjs`, `unit-review/plan-units.cjs`, `unit-review/cross-unit.cjs`, `diff-review/build-packet.cjs`. `advise.cjs` also makes a temporary directory and removes it. Git reads the `.git/config` file of the target checkout. That file can start programs, for example `core.fsmonitor`. `git status` (in `plan-units.cjs`) can also write the index file of the checkout. For this reason, the Toolkit rules run each workflow on a new clone in `run-<N>/src`. The one exception is a diff review of work that is not committed or not pushed: the user builds that packet in their own terminal.
- Network: `deps/scan-deps.cjs`. With `--yes`, it sends the names and versions of public packages to `api.osv.dev`. With `--outdated`, `--sizes`, `--fetch-sources`, or `--fetch-package`, it also connects to the package registries, and it unpacks archives with `tar` and `unzip`. Without `--yes`, it sends nothing.
- Agent processes: `delegate/run-agents.cjs`. With `--yes`, it starts one `claude -p` process for each prompt file, 4 at a time by default. Each process gets only the Read, Grep, and Glob tools on the named directories, and no MCP servers. Each process gets the environment of the caller. Without `--yes`, it starts nothing.

Residual risk: the reviewer processes run with the environment and the permissions of the session or terminal that starts them, including its credentials. `run-agents.cjs` finds `claude` through the PATH of that environment. With the Claude sandbox on, the user runs them in their own terminal, and the agent says so when it gives the commands.

## Output

The skill writes its output outside the repository, to `~/security-audit-skill/<repo>/run-<N>/out`, with the clone in `run-<N>/src`.
When a run ends, the session removes the clone and keeps `run-<N>/out` for the baseline (rule 10).
The reports list defects that are not corrected. Keep them private.
The unit review and the diff review run no target code.
The six-phase audit runs target code only in an OS sandbox without network access.
If no such sandbox is available, it marks the lead `needs_validation`.
