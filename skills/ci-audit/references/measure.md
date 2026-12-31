# Measure CI

## Read all runs

Do not count with `gh run list --limit`. A limit gives a wrong total and no warning. GitHub also returns at most 1,000 runs for one filtered search. The script splits the period until each part fits, and it stops if a run is missing.

1. Create a work directory with `d=$(mktemp -d "${TMPDIR:?}/ciaudit.XXXXXX")`. Register its removal at once, and remove only `"${d:?}"`.
2. Count the runs of each workflow. Use at least the last full month, or the last 150 finished runs if the repository is quiet:

   ```sh
   node <skill directory>/scripts/ci-runs.cjs --repo owner/name --from 2026-12-01 --to 2026-12-31
   ```

3. Read the jobs and steps of the workflow that gates pull requests:

   ```sh
   node <skill directory>/scripts/ci-runs.cjs --repo owner/name --from 2026-12-01 --to 2026-12-31 --workflow "CI" --out "$d"
   ```

The second command sends one request for each run that was not skipped. GitHub allows 5,000 requests an hour. The raw data is in `runs.json` and `jobs.json` for your own questions.

## Read the report

- Compare only runs with the same shape. A shape is the set of jobs that ran and their number, so 4 shards and 6 shards are two shapes. A run that checks only documents makes the median too low.
- Report passed and failed runs separately. A fast failure also makes the median too low.
- A rerun hides the first failure, because GitHub shows only the last result. The script reads each attempt, and it counts a job that GitHub copied into the new attempt only once.
- A test that passes on a retry inside the job leaves the job green, so the script cannot see it. If Playwright or another runner has retries, read the flaky count in its report.
- `Wait` is the time from the creation of a job to its start on a machine. The time that a job waits for another job is not in it.
- The step names decide the part (setup, cache, build, test). If `other` is large, read the names of the largest steps.
- For a finding about parallel jobs, follow the longest chain of jobs. The sum of all jobs is the cost, not the waiting time.
- "Jobs that ended without a runner" with a long wait and a `NO` in the last column means that the repository has no such machine. The script leaves out waits below five minutes, because a newer push replaced those runs.

## Sort the failures

The report names the first failed step of each job. For the test names, read the annotations. They are much smaller than a log:

```sh
gh api "repos/owner/name/check-runs/<job id>/annotations?per_page=100"
```

GitHub keeps only the first annotations of each step, so a run with many failures shows a part of them. For the cause, read the log with `gh run view --job <job id> --log-failed`.

| Cause | Sign |
| --- | --- |
| Environment | The failed step is a checkout, an installation, a service start, or a download |
| Flaky test | The same commit also passed, or the test hit a time limit or a deadlock on a busy machine |
| Outdated test | The fix changed only the test, for example a list or a count that each new feature must update |
| Product bug | The fix changed product code |

To separate the last two, look at the commit that made the check green. Without that commit, write `product bug or outdated test`. A gate that only collects the results of other jobs is not a cause.

## Cost

Multiply the runner minutes of each label by the price of the provider. The script rounds each job up to a full minute, as GitHub and Ubicloud bill it. Read the current price on the page of the provider, and state the date:

- GitHub: <https://docs.github.com/en/billing/reference/actions-runner-pricing>
- Ubicloud: <https://ubicloud.com/docs/about/pricing.md>
- Other providers: <https://runnersbench.com>. It compares only machines with 4 cores, so do not use its numbers for 2 cores.

An account can have a faster machine class with a higher price turned on for the same label. If you cannot see the account, give both amounts.

A new provider is a decision for the user. Propose one only if the wait or the machine speed is the largest part. Give the price for a month with the billing rounding, because a job of 10 seconds can cost a full minute.

## Cores against shards

More cores and more shards both make tests faster, but at a different cost. More cores help only if the job uses the CPU. More shards repeat the setup.

1. Read the CPU use and the free memory of a typical test job. If the log does not show it, propose one measuring step.
2. Compute the fair shard: the total test time divided by the number of shards. A file that is longer than the fair shard can set the time. Before you propose a split, count which shard finishes last over many runs. If the last shard changes from run to run, the total work is the limit, not one file.
3. With a yes from the user, run the same commit as N shards on small machines and as N/2 shards on machines with twice the cores. Run each form at least three times.
4. Report the time to the result, the runner minutes, and the cost of each form.

If the CPU is mostly idle, the tests wait for a database, a timer, or a lock. Then neither form helps much, and the wait is the finding.

## The local loop

Agents run lint, typecheck, and focused tests after each change, so this time repeats many times a day. Measure it on a clean copy of the integration branch, and report it separately from CI time.

1. Export the committed code into the work directory with `git archive`, and install the locked dependencies there.
2. Measure lint, typecheck, and the tests of one changed file: once cold, without tool caches, and then three times warm. State the median, the computer, and the number of cores.
3. Measure also one very small test file. If it takes almost as long as a large one, a global setup costs the time, and each focused run pays for it.
4. Wrap heavy commands with `agent-heavy --`. Never measure two commands at the same time.
5. If a tool uses a cache, run the cache test in [fixes.md](fixes.md) before you recommend it.

## Clean up

Remove the work directory, also when a step fails. Keep the numbers as text in the report.
