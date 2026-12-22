# Native code review commands

The review policy in `shared/AGENTS.md` sets when a review runs. This file gives the commands.

Run the review as a separate headless process from the repository or worktree root, at medium effort.
Match the reviewer to the provider family of the agent that requests the review. Other provider families use Codex.

## Claude

```sh
claude -p "/code-review medium [target]" --model opus --effort medium --safe-mode --setting-sources user --permission-mode dontAsk --strict-mcp-config --allowedTools "Read Grep Glob Bash(git diff *) Bash(git log *) Bash(git show *) Bash(git status *) Bash(git rev-parse *) Bash(git merge-base *) Bash(git ls-files *)" --disallowedTools "Bash(*--output*) Bash(*--ext-diff*)" < /dev/null
```

`--model opus` selects the newest Opus model, which is also the default in the user settings.

### Threat note

If the change touches code that runs outside a sandbox or with more rights than its caller (helpers, installers, CLIs, hooks), add a threat note after the target. The reviewer reads text after the level as extra instructions. Example:

```sh
claude -p "/code-review medium Threat model: helpers excluded from the sandbox run unsandboxed, so environment variables, argv, PATH, and cwd from the calling agent are attacker-controlled." ...
```

For Codex, put the same note in the `[PROMPT]` argument of `codex exec review`.

## Codex

```sh
codex exec review (--uncommitted | --base <branch> | --commit <sha>) -m gpt-6.1-sol --ephemeral -c model_reasoning_effort="medium" -o <file outside the repository>
```

## Tool limits

The Claude reviewer gets only read tools and the listed Git commands. It does not load project settings, hooks, or MCP servers.
These are tool limits, not an OS sandbox. Git configuration in the repository can still start programs.

In a sandboxed session, a nested reviewer can fail to start. In Codex, request native escalation.
In Claude, if the sandbox blocks the reviewer, retry the reviewer command once with `dangerouslyDisableSandbox` and give the reason. In auto mode, the classifier reviews that retry. This is not tested yet.
Do not exclude `claude -p` or `codex` from the sandbox.

A review takes about 1-4 minutes. Run it in the background or with a long timeout.

## Security

Before a push, scan the outgoing commits for secrets:

```sh
trufflehog git file://. --since-commit "$(git rev-parse <upstream>)" --no-verification --no-update --fail
```

Use the upstream branch, for example `origin/main`, as `<upstream>`. If the branch has no upstream, use the merge base with the default branch. If `trufflehog` is not installed, report that and continue.

Always pass the commit ID from `git rev-parse`, not the branch name. `trufflehog` scans a clone, and in that clone `origin/main` is your local `main`. With the name, the scan skips the outgoing commits and still exits with code 0. Run the scan before the push. If `chunks` in the output is 0, the scan covered nothing.

Always keep `--no-verification`. Without it, trufflehog sends each found credential to its provider API to test it. `--no-update` stops the update check. `--fail` exits with code 183 when it finds results. Report hits, but never repeat secret values.

The tools below run only on explicit user request:

- `/security-review` reviews the pending changes. It fits web and API repositories (SQL injection, XSS, authentication). Its rules treat environment variables and CLI flags as trusted and skip shell command injection. Thus it misses threats in helpers and CLIs, such as the ones in this Toolkit. Source: [claude-code-security-review](https://github.com/anthropics/claude-code-security-review).
- `/code-review ultra` is a multi-agent review in the cloud. The user starts it. A few runs are free, then each run costs about $5-25. Use it for large, high-risk changes. Source: [ultrareview](https://code.claude.com/docs/en/ultrareview.md).
- `/security-audit` (the vendored Cloudflare skill) audits a repository in units of about 12 files, reviews one change, or drafts a threat model file. Run a secret scan first. A full audit starts one read-only `claude -p` process for each unit, after you approve the scope and the agent count. Per Cloudflare, one run finds about half of what repeated runs find. It writes to `~/security-audit-skill/<repo>/run-<N>`, outside the repository. A sandboxed Claude session cannot write that output directory unless the sandbox allows it. In the sandbox, the agent does not use the escape for the skill, and it gives you the exact commands to run in your own terminal. The skill audits only a new clone, except a diff review of work that is not pushed. The unit review and the diff review run no target code. The dependency check is the only network step and needs its own approval. Source: [Build your own vulnerability harness](https://blog.cloudflare.com/build-your-own-vulnerability-harness).
