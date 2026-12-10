# Example contract

This example shows sections 1 to 8 of a readiness file, filled for a takeover of a product in active sales. The product has three code repositories, one status repository, and a handoff folder outside Git. Names in angle brackets are placeholders. Each path starts at the project root folder that holds the repositories. A real contract uses exact paths and names, and it contains no credentials.

```markdown
# Readiness: TRACN

Updated: <date and time in UTC> by <session ID>. Contract approved: not approved.

## 1. Goal and milestone

Goal: journeys J1 to J3 work end to end on Staging with real data, so that the pilot can start.
Milestone: <date>. Go or no-go owner: <name>.
Priority document: `tracn-product/NOW.md` (sales focus). Work that does not serve J1 to J3 waits.

## 2. Users and expected load

- Users: <number> pilot accounts, <number> active each day
- Data volume: <the largest workspace that a journey must handle>
- Concurrency: <number> users at the same time on the heaviest step

## 3. Status sources and handoff

| Path | Owns | Reading rule |
|---|---|---|
| `tracn-product/AGENTS.md` | Project rules | Full |
| `tracn-product/NOW.md` | Priorities | Full |
| `tracn-product/docs/CURRENT-PRODUCT-STATE.md` | Observed status | Full |
| `deployment-handoff-2026-10-18/RELEASE-FIX-LIST-2026-11-20.md` (folder outside Git) | Progress log | Find the headings with `grep -n '^## '`. Read from the last heading that starts with `## HANDOFF` to the end, by line range. Never read the whole file. |

Handoff file: `deployment-handoff-2026-10-18/RELEASE-FIX-LIST-2026-11-20.md` (append only).
Walk records: `<repository>/<directory>`, one file for each journey, overwritten at each walk.
Out of date on <date>: <the Production release in `tracn-product/docs/CURRENT-PRODUCT-STATE.md`, newer in the handoff file> | none.

## 4. Repositories and environments

| Repository | Path | Integration branch | Full gate | Merge order |
|---|---|---|---|---|
| API | `tracn-api` | `dev` | `<command>` | <n> |
| Web | `tracn-web` | `dev` | `<command>` | <n> |
| Data services | `pcvc` | `dev` | `<command>` | <n> |

| Environment | URL | How code gets there | Data | Test account (credential reference) | Writes allowed in a walk |
|---|---|---|---|---|---|
| Staging | <URL> | <the deploy that a merge to `dev` starts> | <which data, whose, and why its use is permitted> | <QA account> (<store entry>) | <one workspace with the prefix "readiness". No research start. No invites.> |
| Production | <URL> | Owner only | Live | <none, or view only in the browser session of the owner> | None |

Side effects on Staging: <each action that sends email or calls a paid service> | none.

## 5. Journeys

| ID | Journey | Actor and start state | Steps | Widths | Status | Last walk |
|---|---|---|---|---|---|---|
| J1 | A new user starts and sets up the first workspace | An invited user, never signed in | The table below, with the V9 screen ID for each step | 1440, 2560, 390 | not walked | |
| J2 | <name> | <actor, start state> | <table> | 1440, 2560, 390 | not walked | |
| J3 | <name> | <actor, start state> | <table> | 1440, 2560, 390 | not walked | |

Steps of J1:

| Step | The user does | The user gets | Budget |
|---|---|---|---|
| J1.1 | <action> | <visible result> | <1 s for a page, 3 s for a report> |

Done for a journey:

- One walk passes each step at each width, on Staging with real data.
- Each step stays within its budget.
- No control on the journey screens is dead.
- Each step is as good as the baseline or better.

Done for a batch: reviewed before the merge, CI green on the exact head commit, one PR for each repository.

## 6. Baseline and alternatives

Baseline: `tracn-product/wireframes/prototypes/TRACN-V9-prototype.html` (prototype). It is the target design. An idea that is better than the baseline is a decision for the user.
Alternatives: <Competitor A>, <Competitor B>, <Competitor C>, <the manual way>. Evidence that exists: `tracn-product/evidence/competitors/`. Last verified: <date>.

## 7. Authority

- Decide: technical calls inside the named journeys.
- Propose and wait: the propose list of the skill. A change to an accepted decision record.
- Publish, authorized by plan approval: commits on task branches. Push of task branches. One draft PR for each repository in each batch. Merge to `dev` on green checks for the exact head commit. The Staging deploy that this merge starts.
- Never: the never list of the skill.

## 8. Workers and budget

- Workers and advisers: <one model only, for example Claude Opus 5.5 at medium effort>. No other model without approval.
- Worktrees: each worker has its own worktree. <Authorized by name on date, if the project rules require an instruction.>
- Budget: 3 batches, 3 parallel workers, <end date>.
- Heartbeat: none.
```
