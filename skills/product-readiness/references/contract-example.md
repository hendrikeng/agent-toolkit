# Example contract

This example shows the contract part of a readiness file for a takeover of a product in active sales. Names in angle brackets are placeholders. A real contract uses exact paths and names, and it contains no credentials.

```markdown
## Goal and milestone

Real customers use journeys J1 to J3 on Staging without help. Milestone: <date>.
Priority document: `NOW.md` (sales focus). Work that does not serve the named journeys waits.

## Users and expected load

<number> customer accounts, <number> active users each day, <data volume>.

## Status sources

- `NOW.md`
- `docs/CURRENT-PRODUCT-STATE.md`
- `deployment-handoff-2026-10-18/RELEASE-FIX-LIST-2026-11-20.md` (progress reports go here)

## Journeys

| ID | Journey | Environment | Done criteria |
|---|---|---|---|
| J1 | <Sign up and create the first project> | Staging | See "Done for each journey" |
| J2 | <Import data and read the first report> | Staging | See "Done for each journey" |
| J3 | <Invite a colleague and share a report> | Staging | See "Done for each journey" |

Done for each journey:

- Walked live at 1440 px, 2560 px, and phone width, with real data on Staging
- Each step within its time budget: <for example 1 s for a page, 3 s for a report>
- No dead controls. Dead controls get wired up, not removed.
- CI green on the exact head commit
- One PR for each repository in each batch

## Alternatives

Last verified: <date>. Compare only on J1 to J3.

- The previous version (V9), as the baseline
- <Competitor A>, <Competitor B>, <Competitor C>
- Evidence that exists: `evidence/competitors/`

## Authority

- Decide: technical calls inside the named journeys.
- Propose and wait: removal of features, sources, or code. A change to an accepted decision record. A new customer-facing flow. A provider or model switch. A schema change that loses data. A Production deploy.
- Never: touch Production data. Install skills, plugins, or tools.

## Worker profile and budget

- Workers and advisers: <one model only, for example Claude Opus 5.5 at medium effort>. No change to another model without asking.
- Budget: 3 batches, 3 parallel workers.
```
