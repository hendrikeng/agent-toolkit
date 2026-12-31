# Attribution

This skill is Toolkit text. Parts of it are adapted from the `tune-ci` skill of [`vincentkoc/vstack`](https://github.com/vincentkoc/vstack) at revision `37f72b1cdffcfad1b6f13dd414af6ff7ab4cf662` (2026-12-31), MIT licensed, copyright Vincent Koc. See `LICENSE` in this directory.

## Adapted parts

| Toolkit file | Upstream source |
| --- | --- |
| `SKILL.md`: waiting time and cost together, and the order from measurement to removed work to cheaper work | `SKILL.md` |
| `references/measure.md`: each attempt, runs of the same kind, passed and failed runs apart, billing for each job, and cores against shards | `references/measurement.md`, `references/fleet-patterns.md` |
| `references/fixes.md`: decisions before the machine starts, writers and readers of caches, cache keys, the list of executed tests, and selection that widens when it is unsure | `references/fleet-patterns.md`, `references/adaptive-testing.md` |
| `references/replay.md`: old bugs as a test of the selection | `references/adaptive-testing.md` |

The text is restated in Toolkit words. The article [OpenClaw CI Cost Reduction](https://vincent.build/openclaw-ci-cost-reduction/) is the background of the upstream skill. The Toolkit copies no text from it.

## Not adapted

- Selection by a learned model, and a limit on new test lines: excluded by the user.
- The change that starts the skill without a request: this skill runs only on request.
- The links to OpenClaw pull requests, the review queues, the simulator advice, and the fleet ledger: no Toolkit repository needs them.

`references/fixes.md` also contains the earlier Toolkit file `docs/ci-speed-brief.md`, which this skill replaces. Other ideas come from two shared prompts about fast CI and about old bugs, restated in Toolkit words.
