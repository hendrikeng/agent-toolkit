# Audit workflow

Use this only when the user asks to review or prune tests. The low-value patterns and the retention bar are in `SKILL.md`.

## Find and decide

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
