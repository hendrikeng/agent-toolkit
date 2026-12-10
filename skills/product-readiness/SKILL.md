---
name: product-readiness
description: >
  Invoke only when the user explicitly requests it.
  Take over a project and bring named user journeys to a state that real users
  can use. `assess` reads the project state, walks each journey, fills an
  operations and launch checklist, compares the alternatives, and returns a
  ranked plan. `drive` executes the approved plan in small batches with workers
  until each journey meets its done criteria. Use for "is this ready for
  users", "take this project to launch", /product-readiness.
disable-model-invocation: true
---

# Product Readiness

Usage: `/product-readiness [assess|drive] [readiness file]`

A journey is one task that a user does from start to end, for example "sign up and send the first invoice". This skill brings each named journey to its done criteria. It owns five things:

1. The readiness contract: goal, users, journeys, done criteria for each journey, alternatives, authority, and budget.
2. The live walk of each whole journey, with text evidence.
3. An operations and launch checklist. For each control, it records whether the control exists and whether someone exercised it.
4. A comparison with the alternatives on the same journeys.
5. One ranked gap list. Each gap goes to a worker batch, a specialist skill, or a user decision.

It does not judge code quality, vulnerabilities, UI craft, query speed, test quality, or bug causes. The routing table names the skill for each.

## Rules that apply

The rules in `shared/AGENTS.md` apply. This skill does not restate them. Read these topics there:

- Explicit-request skills
- Service and database tests, temporary directories, evidence as text, and `pg-test`
- CI cost, three fix attempts, flaky tests, and `--match-head-commit`
- The fast gate for workers, the full gate once for each merged batch, and `agent-heavy`
- Permission denials
- The review policy and the secret scan before a push
- Production deploys and destructive actions, which need explicit authorization

For roles and host operations, read `shared/hosts/paseo.md` and `shared/hosts/paseo-roles.md`.

Never install skills, plugins, or tools from an agent session. Use only installed skills. If the plan names a skill that is not installed, report it.

## Authority

- Decide technical calls yourself. Ask the user only for product or business choices.
- Propose and wait for approval before each of these: removal of features, sources, or code. A change to an accepted decision (for example a decision record) or a project rule. A new customer-facing flow. A provider or model switch. A schema change that loses data. A Production deploy.
- If a project rule blocks a better result, report the rule, the better result, and the change that the rule needs.
- A dead control (a button or link that does nothing) gets wired up. Remove it only after the user approves the removal.

## Explicit-request skills

This skill never starts an explicit-request skill by itself. `assess` proposes each audit with its scope, trigger, and cost. The approval of the user at the plan gate is the explicit request. The readiness file records each approval with its date and scope. Each approval is good for one run.

## The contract

The contract is the first part of the readiness file. [references/contract-example.md](references/contract-example.md) shows one.

- Status sources: the contract names each one by exact path, for example `NOW.md`, `docs/CURRENT-PRODUCT-STATE.md`, or a dated handoff file. Never assume a name such as `handoff.md`. If a priority document sets the focus, for example a sales-focus `NOW.md`, follow it.
- Done criteria: each journey gets concrete, checkable criteria. For example, each journey is walked live at 1440 px, 2560 px, and phone width with real data on Staging. Each step stays within its time budget. No control is dead. CI is green on the exact head commit. Each repository gets one PR in each batch.
- Alternatives: the contract names three or four, and it can name the previous version of the product as a baseline. Use only these and the evidence that the project already has, for example an `evidence/competitors/` folder. Do not do open-ended research. Compare only on the named journeys.
- Models: the worker profile and each adviser model follow the contract. The default is the Toolkit profiles of the current provider family and account alias. If the contract names one model only, advisers use that model too. Do not change to another model without asking.
- Budget: default 3 batches and 3 parallel workers.

## The readiness file

- Default path: `docs/READINESS.md` in the repository that owns the product status. The second argument gives another path.
- It follows the documentation rules of the project and links to owner documents. It copies nothing from them.
- It holds the current state, not a log. Overwrite it. Git keeps the history. Keep it near 150 lines.
- If the contract names a handoff file, write progress reports there. The readiness file stays the state.
- Evidence is text: command, result, commit SHA, and date. No screenshots.

The sections, in this order:

1. Goal and milestone
2. Users and expected load
3. Status sources
4. Journeys table: steps, environment, done criteria, status, and evidence
5. Alternatives, with the last-verified date
6. Authority: decide, propose, and never
7. Worker profile and budget
8. Approved audits
9. Checklist status
10. Plan: at most 15 ranked items, or a link to the plan system of the project
11. Open decisions

## `assess`

`assess` changes only the readiness file.

1. Read the project instructions, the status sources, and the last handoff. List each status statement that is out of date.
2. Draft the contract. Ask one round of numbered questions, each with a recommended answer. If decisions stay open, name `/grill-me`.
3. Walk each journey on the named environment and widths. Before the walk, inspect the target, the credentials, the ownership, and the cleanup. Use Production only when the user says so, and only to view. Record pass or fail for each step, the time, and each dead control.
4. Fill [references/checklist.md](references/checklist.md) for the project.
5. Walk the same journeys in the named alternatives, from public sources only. Send no private project data to a search.
6. Read the existing audit reports and their dates.
7. Build the ranked plan and the audit proposals. Use the routing table.
8. Get one review of the plan from the Fable Adviser of the same provider family and account alias, or from the adviser model that the contract names.
9. Write the readiness file, report, and stop.

## `drive`

If the readiness file has no approved plan, refuse and run `assess` first.

1. Run the approved audits first. Merge their confirmed findings into the plan.
2. Take the top items as one batch. Give each independent part one worker. Group the work so that each repository gets one PR in each batch.
3. Integrate and run the full gate once.
4. Walk the affected journeys again.
5. Update the readiness file. Then stop at a gate, or start the next batch.

Stop and report when one of these happens:

- The next action is on the propose list.
- The budget is used.
- A journey still fails after two batches.
- A needed item or audit is not approved.
- The goal conflicts with the priority document of the project.
- A check fails three times.

`drive` ends when each journey meets its done criteria on one exact set of commits, and each required checklist item is "yes" or an accepted "not needed". It then reports ready. Ready never includes a deploy.

## Routing

Class A: the plan names it, and the user starts it. Class B: it runs as a sub-step after the plan is approved. Class C: never called.

| Skill or tool | Class | When |
|---|---|---|
| `ponytail-audit` | B | Proposed at takeover when no report is newer than three months. Scope: the journey code. |
| `ponytail-debt` | A | Only when `ponytail-audit` does not run |
| `ponytail-review` | C | The native review covers batches |
| `security-audit` | A | Always proposed before real users, with scope and budget. Never inside the `drive` loop. |
| `/security-review`, `/code-review ultra` | A | Started by the user only |
| `ui-audit` | B | The walk shows a screen defect. One screen and one mode for each run. |
| `ui-craft` | auto | In UI Workers |
| `database-audit` | B | A journey step misses its time budget in the database |
| `test-audit` | auto | Its prune workflow is class A |
| `diagnosing-bugs` | B | After a first fix failed |
| `grill-me` | A | Product decisions stay open after one round of questions |
| `react-doctor` | B | React and Next.js only. One full scan at the start of `drive`. Never on Vue. |
| Framework skills, `simple-english`, `caveman` | auto | By their descriptions |
| Native review, secret scan | auto | By policy |
| `pg-test`, `agent-heavy` | tool | As `shared/AGENTS.md` says |
| Paseo roles | | The Orchestrator runs this skill. Workers and UI Workers do batches. The Fable Planner only for a large or risky item. |
| `paseo-advisor` | | One review before the plan gate, and for hard decisions |
| `paseo-committee` | | Only when stuck, with user approval |
| `paseo-handoff` | | At the context limit. Point to the readiness file. |

## Cost

- Use no heartbeat by default. Workers send a notification when they finish.
- Use a heartbeat only for external state that sends no notification, such as CI or a deploy. Give it `maxRuns` or `expiresIn`, and delete it after.
- For an unattended night, use one heartbeat every 60 minutes as a stall check.
- Create no schedule.

## Output

Report these parts:

1. The journeys table
2. The checklist status
3. The ranked plan
4. `Decisions for you:` each product or business choice, and each item on the propose list
5. `Not verified:` each check that you skipped, with the reason
