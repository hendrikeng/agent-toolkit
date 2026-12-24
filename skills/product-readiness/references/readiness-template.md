# Readiness: <product>

<!-- Add the document header that the project requires. Follow the documentation rules of the project. -->
<!-- This file holds the current state. Overwrite it. Keep it under 150 lines. Link to owner documents, and copy nothing from them. -->
<!-- No credentials, no personal data, no private customer values. Delete each guidance comment when you fill its section. -->

Updated: <date and time in UTC> by <session ID>. Contract approved: <name, date> | not approved.

## 1. Goal and milestone

<!-- One sentence that someone can test. Name the environment, the data, and what starts when the goal is met. -->
Goal: <journeys J1 to Jn work end to end on <environment> with <data>, so that <event> can start>.
Milestone: <date>. Go or no-go owner: <name>.
Priority document: `<path>`. <One line: what it permits and what waits.>

## 2. Users and expected load

<!-- Numbers, not words. If nobody knows a number, write "unknown" and add a decision in section 12. -->
- Users: <who, how many accounts, how many active each day>
- Data volume: <the largest real record set that a journey must handle>
- Concurrency: <users at the same time on the heaviest step>
- Features that nobody uses: <name, confirmed by name on date> | none. They get no journey and no audit scope.

## 3. Status sources and handoff

<!-- Exact paths. One reading rule for each. A large file gets a rule that reads only a part. -->
| Path | Owns | Reading rule |
|---|---|---|
| `<repository>/AGENTS.md` | Project rules | Full |
| `<repository>/<priority file>` | Priorities | Full |
| `<repository>/<state file>` | Observed status | Full |
| `<folder>/<handoff file>` | Progress log | Search the headings. Read from the last heading that starts with `## HANDOFF` to the end. |

Project root: `<absolute path of the folder that holds the repositories>`.
Handoff file: `<path>` (append only) | none.
Walk records: `<directory>`, one file for each journey, overwritten at each walk.
Out of date on <date>: <statement, source, newer source> | none.

## 4. Repositories and environments

| Repository | Path | Integration branch | Full gate | Merge order |
|---|---|---|---|---|
| <name> | `<path>` | `<branch>` | `<command>` | 1 |

<!-- Credential reference: the name of the store entry, never the value. -->
| Environment | URL | How code gets there | Data | Test account (credential reference) | Writes allowed in a walk |
|---|---|---|---|---|---|
| Staging | <URL> | <a merge to `<branch>` starts the deploy> | <which data, whose, and why its use is permitted> | <account> (<store entry>) | <for example: one workspace with the prefix "readiness". No paid action. No email to real people.> |
| Production | <URL> | Owner only | Live | <none, or view only in the browser session of the owner> | None |

Side effects on <environment>: <each action that sends email, takes money, or calls a paid service> | none.

## 5. Journeys

<!-- If the project has journey documents, link to their step IDs and copy no steps. If not, list at most 8 steps for each journey. -->
<!-- Widths in pixels. Each step has a time budget at the data volume of section 2. -->
| ID | Journey | Actor and start state | Steps | Widths | Status | Last walk |
|---|---|---|---|---|---|---|
| J1 | <name> | <actor, start state> | `<journey document>` <step IDs>, or the table below | 1440, 2560, 390 | <not walked / n of m steps pass / done / changed after the last walk> | <date, commits, link to the walk record> |

Steps of J1 (only if no journey document exists):

| Step | The user does | The user gets | Budget |
|---|---|---|---|
| J1.1 | <action> | <visible result> | <1 s> |

Done for a journey:

- One walk passes each step at each width, on the environment and data above.
- Each step stays within its budget.
- No control on the journey screens is dead.
- <Project criteria, for example: each step is as good as the baseline or better.>

Done for a batch: reviewed before the merge, CI green on the exact head commit, one PR for each repository.

## 6. Baseline and alternatives

<!-- The baseline is something that an agent can open: a previous version, a prototype, or a design specification. -->
<!-- Compare only on the journeys above. Each claim about an alternative has a public source and a date, or the mark "unverified". -->
Baseline: `<path or URL>` (<previous version / prototype / specification>). An idea that is better than the baseline is a decision for the user.
Alternatives: <A>, <B>, <C>, <the manual way>. Evidence that exists: `<path>`. Last verified: <date>.

| Journey | Baseline | <A> | <B> | <Manual way> | Result |
|---|---|---|---|---|---|
| J1 | <steps, time> | <steps, or "unverified"> | | | <better / equal / worse, with one reason> |

## 7. Authority

- Decide: technical calls inside the named journeys.
- Propose and wait: the propose list of the skill. <Project items.>
- Publish, authorized by plan approval: <commits on task branches. Push of task branches. One draft PR for each repository in each batch. Merge to `<integration branch>` on green checks for the exact head commit. The deploy to <walk environment> that this merge starts.>
- Never: the never list of the skill. <Project items.>

## 8. Workers and budget

- Workers: <profile, or model and effort>. Advisers: <profile or model>. No other model without approval.
- Worktrees: each worker has its own worktree. <Authorized by name on date, if the project rules require an instruction.>
- Budget: <3> batches, <3> parallel workers, <end date or time limit>.
- Heartbeat: <none / one every 60 minutes for an unattended run>.

## 9. Approvals

<!-- One row for each approval. An audit approval covers one run if it names no number. -->
| What | Scope | Trigger | Runs | Approved by, date | Last run: date, commit, open findings |
|---|---|---|---|---|---|
| Plan | Items <1 to n> | | | <name, date> | |
| `security-audit` | <scope, profile, budget> | Before real users | 1 | <name, date> / declined <date> | |

## 10. Checklist status

<!-- One line of counts. Then only the items that are not ready. Evidence is text. -->
Ready: Operate <n of m>, Users and money <n of m>, Legal <n of m>, Supply <n of m>, Accessibility <n of m>, Speed <n of m>, Load <n of m>, Public pages <n of m>, Measurement <n of m>, Launch <n of m>, Project gates <n of m>. Not needed: <IDs, accepted by name on date>.

| ID | Exists | Exercised | Evidence or gap | Route |
|---|---|---|---|---|
| <O4> | yes | no | <No restore rehearsal is recorded> | <Plan item 3> |

## 11. Plan

<!-- At most 15 ranked items, or one link to the plan system of the project. One item has one concern. -->
Status: <draft / approved items 1 to n on date / batch n of m>.

| # | Item | Serves | Route | Repository | Acceptance | State |
|---|---|---|---|---|---|---|
| 1 | <item> | <J2.4> | <Worker batch 1> | <name> | <J2.4 passes at each width> | <open / in batch 1 / merged `SHA` / walked> |

## 12. Decisions and accepted risks

<!-- Each decision is a yes or no question with a recommendation. When the user answers, record the answer where it applies and remove the row. -->
| # | Decision for the user | Recommendation | Blocks |
|---|---|---|---|
| 1 | <question> | <answer> | <plan item or journey> |

Accepted risks: <risk, accepted by name on date> | none.
Not verified: <check, reason> | none.

## 13. Run state

<!-- The next session resumes from this section. Update it before each handoff and each stop. -->
- Batch: <n of m>, <state>. Next action: <one line>.
- Coordinator: <session ID>, workspace <ID>.
- Workers: <ID, role, workspace ID, branch, PR, state> | none.
- Heads: <repository `SHA` on branch>. Deployed on <environment>: <SHAs>.
- Heartbeats: <ID, purpose, end> | none.
- Stopped because: <stop condition> | running.
