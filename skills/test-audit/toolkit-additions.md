# Toolkit additions to Test Audit

## Property tests

A property test checks one rule against many generated inputs, for example "the parts add up to the total" or "an export that is imported again gives the same data".

- Use the property test library that the repository has. If it has none, propose `fast-check` for TypeScript or Hypothesis for Python, and wait for approval.
- State the rule without a copy of the logic under test.
- Limit the number of runs, so that the fast gate stays fast.
- Print the seed on a failure, so that anyone can repeat it.
- Keep each real failure as an example test with fixed values.

## Playwright traces

For a failed Playwright test with a trace, run `npx --no-install playwright trace --help`. If it lists `open` and `actions`, inspect the trace: `open <trace.zip>`, `actions --errors-only`, `action <id>`, `snapshot <id>`, `requests --failed`, `console --errors-only`, `close`. The full guide is `lib/tools/skills/playwright-trace/SKILL.md` in the installed `playwright-core`. If the command is missing, read the error context and the HTML report. Do not upgrade Playwright or install its skills for this.

## UI test patterns

In an audit, also look for these patterns in UI tests. Each one has low value only when no retained contract depends on it.

- A snapshot of rendered output. The renderer under test makes the expected value. Keep a snapshot of a public output format, for example generated code, if a person reviews each change to it.
- A test that only renders a component and asserts nothing more. A boundary test that renders the same component makes it redundant.
- An assertion on a CSS class name or on exact text. Keep an assertion on text that is a contract, for example legal text or an error code. Prefer a query by role or label.
- An assertion that a mock was called, when the test can assert the visible result or the returned value.

For each test that you keep, name the regression that it catches. If you cannot name one, the test is a deletion candidate. Delete it only with the facts that the audit workflow lists.

## Audit numbers

Run the same test command once before and once after the audit. Report the test count and the run time of each run. One run gives no stable time, so say so.
