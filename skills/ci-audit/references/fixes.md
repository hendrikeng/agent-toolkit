# Known fixes and their traps

Cut work first. Then make the rest faster. A small extra cost, up to about 1 USD a month for one repository, is acceptable if the result of a pull request arrives much earlier. Report the monthly cost of each option.

## Failures and hidden failures

- Outdated tests: if a list or a count in a test fails for each new feature, send it to `/test-audit`. The local fast gate must run such a check, so that it fails before the push.
- Flaky tests: fix the cause. If the cause is a time limit on a busy machine, make the test do less work or give it a machine without other tests. Do not raise the limit.
- Environment: install fixed versions from a cache that the integration branch fills. A download from a public mirror in each job fails at some time.
- A gate that collects results accepts only `success`, or `skipped` for a job that the change does not need. `cancelled` is not a pass.
- If a path filter skips a whole workflow, its required check waits forever. Skip the job with `if` instead, and let one small job always report.
- Prove that the shards together run each test file once. Compare the files in the reports with the files in the repository, and fail if one is missing.

## Wait and machines

- Use a runner that the repository really has. If a label never got a machine, find out who owns the runner account first. An employer and a private project never share one. Then propose a machine that the owner of the repository has. A new provider or app is a decision for the user.
- Keep the provider in one place, for example `runs-on: ${{ vars.CI_RUNNER || 'ubuntu-latest' }}`. A wrong label waits up to 24 hours, so check after each change that one run gets a machine.
- "The job was not started because recent account payments have failed or your spending limit needs to be increased" can also mean that the free minutes of the month are used up. Compare the minutes of the month with the free amount before you change the provider.
- Compare providers with the real minutes of a month, for the machine size in use. Include rounding, the free amount, what the price is after a startup offer ends, and whether a personal account can use it.
- Cancel the run in progress when a new commit arrives on the same branch (`concurrency` with `cancel-in-progress`). Do not cancel runs on the integration branch or deploys.
- Skip drafts and changes to documents only. Decide it in the `if` of the job, because a decision in a step already pays for the machine.
- Give title, label, and code events different `concurrency` groups, and make sure that a title or label event starts no tests.
- Put very small checks into one job that reports each failure. Each job pays for its own start and rounding.

## Setup and caches

- Let only the integration branch write caches, and let pull requests read them. A cache of a pull request is not visible to other pull requests, so its upload is lost time.
- Compare restore plus save with the work that the cache avoids. If it does not win, delete it.
- Build the key from the lock file, the runtime version, the operating system, and the processor type.
- Use a clone without old file contents (`filter: blob:none`) if a job needs the history only for a comparison. With `persist-credentials: false`, a private repository cannot load missing contents later. Then use a full clone. A shallow clone can lose the merge base.
- Skip install scripts in jobs that do not need them.

The cache test: a result cache must prove that it still finds a new error in a dependent file that did not change. Fill the cache, break the type or the export in one file, and run again with the cache and without it. Both runs must report the same errors in the unchanged files. ESLint `--cache` and `vue-tsc -b` failed this test in one Vue project, and `vue-tsc -p` passed it. So do not recommend ESLint `--cache` by default.

## Tools

No tool is a fixed default. Look at the measured parts first: a linter that is three times faster saves nothing in CI if it takes 5 of 1,800 seconds. It can still be worth it for the local loop.

Bun is the first candidate to test for JavaScript and TypeScript. State the version, because `bun check` needs 1.4.3, `bun fmt` 1.4.4, and `bun lint` and `bun check -i` 1.5.0. Decide each part alone:

| Part | Compare with | Trap |
| --- | --- | --- |
| `bun check`, `bun check -i` | `tsc` | It writes no files. It does not check Vue files without extra setup. Run the cache test for `-i`. |
| `bun lint` | oxlint, ESLint | It can lack a rule that the project uses. Compare the findings on clean code and on planted errors. Vue files still go to ESLint. |
| `bun fmt` | oxfmt, Prettier | It formats some files differently, so the first commit changes files. |
| `bun test` | Vitest, `node --test` | The tests then run in Bun, not in Node.js. If production uses Node.js, a test can pass or fail for another reason. It does not read `vitest.config.ts`, so global setup, projects, and shards need a port. |
| `bun install` | pnpm, npm | It does not check `engines`. Keep the protections that the project uses, such as a minimum release age and strict peer dependencies. If a deploy reads the lock file, change the deploy in the same step. |

For each switch, run the old and the new tool on the same commit, with suppressions removed. Compare the number of files, the number of tests, and each finding. Then plant one error of each important kind. Tests run on the runtime of production, so the two change together.

A move of production to Bun is its own project. Before it, prove these points on the production image: the full suite passes, crashes and exit codes behave the same, a stop signal ends all work in time, error reports arrive, child processes and native modules work, the response time and the memory are better under real load for some hours, and one command goes back to Node.js. A faster import alone is no reason. Measure the whole cold start. To test the runtime without a new test runner, start the present one with Bun, for example `bun --bun vitest run`.

Before a switch of the test runner, make the comparison fair. A new runner that ignores the global setup looks much faster than it is. In the first trial of this audit, `bun test` looked 8 times faster than Vitest. With the same setup on both sides, it was 1.5 times faster, and the setup was the real problem. Also try the cheap settings of the present runner first, for example the pool type, the isolation, and the number of workers.

## Tests

- Start the app once for each worker, and reuse it. Without isolation between files, reset the state after each file, and run the files in random order to find leaks. Keep the isolation for tests of processes, databases, and end-to-end flows that need it.
- Give a costly global setup only to the tests that use its result. Create the result on first use, or store it in a file with a key from its inputs.
- Replace a fixed sleep with a wait for a condition that has a limit, or with a fake timer.
- Replace real network calls with a local stub, and turn off telemetry. Bind to `127.0.0.1`, because the lookup of `localhost` can wait.
- Reuse the sign-in state in browser tests, and test a built app.
- Split the longest file when it sets the time of its shard. Balance the shards by the recorded time of each file, with a place for new files.
- Give each shard its own database. Set the number of workers to the number of cores.

### Database tests

For PostgreSQL, use `../../test-audit/references/database-tests.md` from this directory. It says how to measure, when a template or a copied server helps, and which settings a throwaway server may use. In CI, also check these points:

- Count the servers and the runs of all migrations in the log of one full run.
- Keep one job that runs the real migrations from the start.

## Job shape

- Run lint, typecheck, build, and tests beside each other. A required job waits for another one only if it needs its files.
- Build shared files once, and give them to the test jobs.
- If one job already checks the types, turn off the same check in the build.
- For the same commit, reuse a green result instead of a second run. Bind it to the exact file tree, and run again if there is any doubt.

## Test selection

- Use the merge base, the imports, and an explicit list for inputs that no import shows: lock files, compiler settings, schemas, migrations, fixtures, and workflows. These run the full suite.
- If the selection cannot decide, it runs more tests, not fewer.
- Give each selected test a reason in the log, and keep a switch for the full suite.
- Hide a real change from the obvious path once, and make sure that CI fails. The bug replay in [replay.md](replay.md) is the stronger proof.

## Keep it fast

- Put a budget on the work steps, not on the setup of the machine. A slow download is not a slow test.
- A local hook before the push runs format, lint, and typecheck on the changed files. It never runs an AI review.
- Print each failure as `file:line`, with one command that repeats it locally.

## Delivery

- Group the changes into few pull requests, for example tools, tests, and the shape of CI. Put the numbers before and after from real runs in each one.
- Upgrade a dependency that a faster tool needs in its own commit.
- Do all work that needs no human first. Give the work that needs an account, a secret, or a larger bill as one list with the monthly cost.
- If hosted CI cannot run, the release rules in `shared/AGENTS.md` apply.
