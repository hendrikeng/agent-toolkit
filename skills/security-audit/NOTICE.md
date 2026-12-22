# Attribution

Vendored from [`cloudflare/security-audit-skill`](https://github.com/cloudflare/security-audit-skill),
skill `security-audit`, at revision `ff8913ca900023b4b50b7d0db54fb9c321d7d29f`
on 2026-12-22.

The upstream skill is MIT licensed. See `LICENSE` in this directory.

## Local changes

- `SKILL.md` frontmatter: `disable-model-invocation: true` and the description prefix "Invoke only when the user explicitly requests it." As a result, the skill loads only on an explicit request (`/security-audit`). The description also drops "or in CI", because the Toolkit rules forbid a workflow in CI.
- `SKILL.md`: the section `Toolkit rules`. It sets who starts agents, the handling in the sandbox, the model, the effort, the approval limits, the output directory, and the clone to audit.
- Not copied: the upstream README, the CI files, the `bench/` directory, the `containers/` directory, and all test files.
- Not copied: the examples (`examples/`, `diff-review/examples/`, `unit-review/examples/`) and the Oh My Pi files (`delegate/omp-audit-reader.md`, `delegate/omp-source.py`). The documents still name these files and `containers/README.md`.
- All other files are unchanged. The scripts copy text from the class files into each prompt. Do not edit those files.

## What the scripts do

The scripts use only built-in Node.js modules. They do not run the code of the audited repository. The scripts that run `git` on the target turn off the programs that its Git configuration names (see below).

- No process and no network: `attack-classes.cjs`, `framework-defaults.cjs`, `org-context.cjs`, `deps/parsers.cjs`, `diff-review/gate.cjs`, `unit-review/merge-units.cjs`, `unit-review/final-report.cjs`, `validate-findings.cjs`, `validate-coverage-ledger.cjs`.
- `git` commands on the target checkout and no network: `advise.cjs`, `unit-review/plan-units.cjs`, `unit-review/cross-unit.cjs`, `diff-review/build-packet.cjs`. `advise.cjs` also makes a temporary directory and removes it. `safe-git.cjs` runs these commands. It turns off the programs that the `.git/config` file of the target can name (for example `core.fsmonitor`), the network transports, the download of missing objects, and optional writes to the index file. `plan-units.cjs` also runs a plain `git status` on the directory of the skill, not on the target. As a second protection, the Toolkit rules run each workflow on a new clone in `run-<N>/src`. The one exception is a diff review of work that is not committed or not pushed: the user builds that packet in their own terminal.
- Symbolic links: `target-files.cjs` and `safe-open.cjs` control which target files a script opens. If the repository tracks symbolic links, a script stops with exit status 11 until the user chooses `--accept-symlinks` or `--skip-symlinks`. Two upstream limits remain. With `--skip-symlinks`, a linked manifest or `Dockerfile` stops `scan-deps.cjs` (rule 12). With `--accept-symlinks`, the scripts also follow links that are not tracked and thus not in the list. A new clone has no such links (rule 11).
- Network: `deps/scan-deps.cjs`. It also runs `git` on the target through `safe-git.cjs`. With `--yes`, it sends the names and versions of public packages to `api.osv.dev`. With `--outdated`, `--sizes`, `--fetch-sources`, or `--fetch-package`, it also connects to the package registries, and it unpacks archives with `tar` and `unzip`. Without `--yes`, it sends nothing.
- Agent processes: `delegate/run-agents.cjs`. With `--yes`, it starts one `claude -p` process for each prompt file, 4 at a time by default. Each process gets only the Read, Grep, and Glob tools on the named directories, and no MCP servers. Each process gets the environment of the caller. Without `--yes`, it starts nothing. With `--self-test`, it also makes a test file in the temporary directory and a test server on `127.0.0.1`, to prove that a reviewer cannot write or connect. The script supports other agent programs, but the Toolkit uses only `claude`.

Residual risk: the reviewer processes run with the environment and the permissions of the session or terminal that starts them, including its credentials. `run-agents.cjs` finds `claude` through the PATH of that environment. With the Claude sandbox on, the user runs them in their own terminal, and the agent says so when it gives the commands.

## Output

The skill writes its output outside the repository, to `~/security-audit-skill/<repo>/run-<N>/out`, with the clone in `run-<N>/src`.
When a run ends, the session removes the clone and keeps `run-<N>/out` for the baseline (rule 10).
The reports list defects that are not corrected. Keep them private.
The unit review and the diff review run no target code.
The six-phase audit runs target code only in an OS sandbox without network access.
If no such sandbox is available, it marks the lead `needs_validation`.
