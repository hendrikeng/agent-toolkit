# Upstream source

Source: [openclaw/openclaw](https://github.com/openclaw/openclaw/blob/bf3646103f7c3ad96ff3ecadb7c6b794c3e8eb6d/.agents/skills/test-audit/SKILL.md).

Current reviewed pin: `bf3646103f7c3ad96ff3ecadb7c6b794c3e8eb6d` (2026-12-31). `scripts/upstream.json` uses this pin. The history below lists each review.

First vendored from revision `b74bd07a2fb073d04b1f2de3687513d495d26f11`.

This version keeps the authoring gate and focused audit workflow. It removes OpenClaw-specific commands, campaign orchestration, and mandatory AI review. The Toolkit review policy remains authoritative.

Reviewed against revision `3195fba90643c3897c538f2f6891c405331bee9c`. That revision compresses the same rules into a telegraphic style and moves the audit workflow to `references/audit.md`, with links to OpenClaw-only documents. The Toolkit keeps its plain-English version. It adds two generic rules from that revision: report a pre-fix failure that you cannot show, and run the dead-code check after you remove tests.

Reviewed against revision `caf6a4006332c9ecb42d67640de4247a20947c4e`. The Toolkit adds its rule to test through the caller when a helper test cannot catch a broken caller. The Toolkit keeps one primary test owner for each contract and no repeated regression at each layer, which upstream removed. It also adds a pattern for expected values that a test recomputes with the logic of the code, from `mattpocock/skills` `tdd`.

Reviewed against revision `1d823ecb640480569c085fbe4706d194f4bd2001` on 2026-12-10. That revision removes the line-count baseline from OpenClaw campaign files that the Toolkit does not vendor. The Toolkit keeps its rule to prefer net-negative production code when it removes a test-only seam.

Reviewed against revision `198cfde8859a78eaa63f7956a1ef132a51860b92` on 2026-12-19. That revision compresses the text again and removes the mandatory AI review, which the Toolkit removed before. The Toolkit adds four authoring rules from it: a new function alone needs no test, do not assert a type guarantee at runtime, move a test with many internal mocks to the next public interface, and fix a test that a refactor breaks when the contract still holds. The Toolkit does not copy the OpenClaw links and the campaign changes.

Reviewed against revision `827a4056b6d7c3c321469d9398a5b5335d149c11` on 2026-12-22. That revision changes only link paths to OpenClaw documents, which the Toolkit does not copy. The Toolkit text did not change.

Reviewed against revision `bf3646103f7c3ad96ff3ecadb7c6b794c3e8eb6d` on 2026-12-31. That revision moves the authoring rules to the OpenClaw testing skill and the retention bar to `references/audit.md`. The Toolkit already has these rules in its own `SKILL.md`, so its text did not change.

Toolkit change: the last line of `SKILL.md` points to `toolkit-additions.md`. That file is Toolkit text, not upstream text. It points to the trace commands and the trace guide that the installed Playwright ships. It also lists UI test patterns and the numbers of an audit. When you update from upstream, keep the file and add the pointer line again.

Toolkit change on 2026-12-31: `SKILL.md` adds the order of checks that keep a bug from coming back, two low-value patterns (change detectors and fixed sleeps), and the count of repeated bad patterns in an audit. `toolkit-additions.md` adds the rules for property tests. The ideas come from shared prompts and are restated in Toolkit words. `references/database-tests.md` and the section "Database tests" are Toolkit text. When you update from upstream, add these parts again. The audit workflow, its validation, and its report are in `references/audit-workflow.md`, so that normal test work loads less text.
