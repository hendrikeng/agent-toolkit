---
name: test-audit
description: Use whenever writing, changing, reviewing, or auditing tests. Gate new tests and find low-value, implementation-coupled, or duplicate tests and the test-only production seams they require.
license: MIT
---

# Test Audit

Use the authoring gate for each new or changed test. Use the audit workflow only when the user asks to review or prune tests. Optimize for confidence, not deletion count.

This skill is first-model test guidance. It does not trigger an AI review. Follow the repository's review policy at commit, push, pull request, merge, or ship boundaries.

## Authoring gate

Before you add or change a test, answer these questions:

1. What observable behavior, invariant, or independent contract does it protect?
2. What credible regression makes it fail?
3. Why does existing coverage not catch that failure? If a helper test still passes when the caller is broken, test through the caller.
4. Does it need a production export, flag, wrapper, or injection hook that no production caller needs?

A new function alone needs no new test. If an answer is missing, do not add the test. Extend an existing test before you write a new one. Do not add runtime assertions that only repeat a guarantee of the type system. If a test needs many mocks of internal modules, move it to the next public interface, or report the design problem before you add test scaffolding.

Give each contract one primary test owner at the strongest practical boundary. Add a test at another layer only for a distinct risk that the owner cannot reach, such as transport or lifecycle behavior.

Prefer an existing table, fixture, or owner-boundary test over a near duplicate. A test that breaks after a behavior-preserving refactor usually tests implementation instead of behavior. If a refactor breaks a test, first look for a real behavior change. If the contract still holds, fix the test. Do not keep the old implementation only to make the test pass.

A bug regression test must fail on the pre-fix code for the intended reason and pass after the owner-boundary fix. If you cannot show the pre-fix failure, report that. Do not repeat the same regression at each layer that it crosses.

To keep a bug from coming back, take the first of these that works:

1. A type that makes the wrong state impossible, for example separate ID types or a switch that must handle each case.
2. A lint rule for the pattern, or a forbidden import across a boundary.
3. A property test, for a rule that must hold for many inputs: money and tax sums, dates, import and export round trips, parsers, and permissions. Read "Property tests" in `toolkit-additions.md` first. Do not use one for UI or simple create, read, update, and delete code.
4. An example test for this one bug.

The check must catch the mistake, not only this instance. Do not write a check that matches the exact text, file, or line of the old bug.

## Database tests

Before you add a PostgreSQL test with its own server, database, or schema, and when database tests are slow, read [references/database-tests.md](references/database-tests.md). In short:

- Reuse the fixture of the repository. Do not write a second one.
- Measure the server start, the schema, the seed data, the test body, and the reset before you change anything.
- Give a test only the isolation that it needs: a reset for rows, a copied database for its own schema, a copied server for roles, and the real migrations only for tests of migrations.
- Tests run on the same runtime and the same PostgreSQL major version as production.

## Low-value patterns

Reject or audit tests with these patterns unless they independently protect a retained contract:

- no assertions;
- self-comparisons or identity copies;
- copied fixtures, inventories, manifests, or export lists;
- exact source, import, or string searches;
- private predicate or call-shape tests that a real boundary test duplicates;
- duplicate invocations of the same contract;
- local replays of a shared helper;
- tests that exist only to preserve test-only exports, globals, wrappers, or flags;
- dead production code whose only callers are tests;
- expected values made by the helper or renderer under test;
- expected values that the test recomputes with the same logic as the code, for example `expect(add(a, b)).toBe(a + b)`; use a literal, a worked example, or the spec;
- mocks that implement the asserted behavior;
- one identical mock that stands in for different APIs;
- fixtures that supply the receipt, admission, persistence, or callback order that the owner must produce;
- capability tests that repeat declared flags instead of exercising the promised behavior;
- change detectors, which fail on each edit and on no wrong behavior, for example a snapshot of the fixed code;
- fixed sleeps; wait for a condition with a limit, or use a fake timer;
- a new server or a replay of all migrations for a test that changes only rows;
- negative controls that pass because of a different guard or an unreachable path;
- names or fixtures that promise more behavior than the input exercises.

## Retention bar

Keep a test when it independently enforces a public API, protocol, configuration, migration, storage, security, platform, default, package, release, or architecture contract. Also keep:

- observable call ordering;
- regressions with a credible failure mode;
- source inspection when it is the cheapest independent guard and survives identifier-only refactors;
- a failing retained test that reveals a product defect.

Static or slow tests are not automatically low value. Similarity to implementation is not sufficient evidence for deletion.

## Audit workflow

Keep discovery read-only until you have evidence. Read the complete test and its production owner. Also read the entry point, callers, sibling implementations, overlapping tests, CI routing, relevant history, and scoped agent instructions.

Record these facts for each deletion candidate:

- exact test name and location;
- the failure that it can detect;
- non-test callers of its production or support seam;
- the stronger owner-boundary proof that remains, or why no proof is necessary;
- relevant history and the reason that the test or seam exists;
- production or test-support code that deletion unlocks;
- risk and the focused validation command.

If a fact is missing, do not delete the candidate.

Agents copy the test patterns that they find. Count each bad pattern across the repository, report the ones that repeat most, and fix or remove those first.

Choose one coherent owner-boundary batch. Remove obsolete test-only production seams instead of preserving aliases. Move retained regressions to their canonical owner. Consolidate repeated assertions into one owner-boundary contract.

Do not add replacement tests that restate the same implementation. Prefer net-negative production code when removing a test-only seam.

## Validation

1. Run the smallest owner and sibling tests.
2. For a removed source search or plan assertion, run the executable owner or its dry run.
3. Run targeted formatting and `git diff --check`.
4. After you remove tests, run the repository's dead-code or unused-export check, if it has one. Removed tests can leave orphaned support files and exports.
5. Inspect the final diff. Report production code separately from tests and test support.

## Report

Report:

- the bad patterns that repeat most, with their counts;
- the low-value categories removed;
- production owner simplifications;
- false positives retained and why they remain valuable;
- focused validation that ran;
- production code versus test and test-support changes;
- named follow-ups.

Toolkit additions: for database tests, read `references/database-tests.md`. For property tests, a failed Playwright test, UI test patterns, and audit numbers, read `toolkit-additions.md` in this directory.
