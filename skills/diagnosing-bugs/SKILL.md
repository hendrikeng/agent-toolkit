---
name: diagnosing-bugs
description: Invoke only when the user explicitly requests it. Diagnosis loop for hard bugs, flaky tests, and performance regressions. Build a feedback loop that fails on the bug, then minimize, form hypotheses, instrument, fix, and add a regression test.
disable-model-invocation: true
---

# Diagnosing Bugs

This skill is a procedure for hard bugs. Do all phases. Skip a phase only when you state a clear reason.

Toolkit rules for temporary directories, service and database tests, heavy commands, and the sandbox apply to all phases.

## Redact

This skill makes you show commands, output, and captured artifacts. **Redact each secret first**: write `<REDACTED>` in its place. Build loops on environment variables, so that the credential stays in the environment and not in the output that you show. Captured artifacts contain authentication headers. Quote only the lines that carry the signal.

If the redacted output is not sufficient to diagnose the bug, tell the user and ask for help.

## Phase 1: Build a feedback loop

**This phase is the skill.** The other phases are mechanical. With a **tight** pass/fail signal that fails on _this_ bug, you will find the cause. Bisection, hypothesis tests, and instrumentation all use this signal. Without the signal, reading code does not find the cause.

Put most of your effort here. Be aggressive and creative, and do not stop early.

### Ways to build a loop, in approximate order

1. **Failing test** at the seam that reaches the bug: unit, integration, or end-to-end.
2. **Curl or HTTP script** against a running dev server.
3. **CLI call** with a fixture input. Compare stdout with a known-good snapshot.
4. **Headless browser script** (Playwright or Puppeteer). Drive the UI and assert on DOM, console, or network. For a failed Playwright test with a trace, run `npx --no-install playwright trace --help`. If it lists `open` and `actions`, inspect the trace: `open <trace.zip>`, `actions --errors-only`, `action <id>`, `snapshot <id>`, `requests --failed`, `console --errors-only`, `close`. The full guide is `lib/tools/skills/playwright-trace/SKILL.md` in the installed `playwright-core`. If the command is missing, read the error context and the HTML report. Do not upgrade Playwright or install its skills for this.
5. **Replay of a captured trace.** Save a real request, payload, or event log to disk. Replay it through the code path in isolation.
6. **Throwaway harness.** Start a small subset of the system, for example one service with mocked dependencies. Run the bug code path with one function call.
7. **Property or fuzz loop.** If the output is sometimes wrong, run 1000 random inputs and look for the failure mode.
8. **Bisection harness.** If the bug started between two known states (commit, dataset, version), automate "start at state X, check, repeat", so that you can use `git bisect run`.
9. **Differential loop.** Run the same input through the old and the new version, or through two configurations. Compare the output.
10. **Human steps.** Use this only as the last method. If a human must act, stop. Ask the user to do the steps and paste the redacted output.

When you have the correct feedback loop, the bug is almost fixed.

### Tighten the loop

Treat the loop as a product. When you have _a_ loop, **tighten** it:

- Make it faster: cache setup, skip unrelated initialization, narrow the test scope.
- Make the signal sharper: assert on the specific symptom, not on "did not crash".
- Make it more deterministic: pin the time, seed the random generator, isolate the filesystem, block the network.

A flaky loop of 30 seconds is not much better than no loop. A deterministic loop of 2 seconds is tight.

### Non-deterministic bugs

The goal is not a clean repro. The goal is a **higher reproduction rate**. Run the trigger 100 times, run in parallel, add stress, narrow the timing windows, or add sleeps. A bug that fails 50% of the time is debuggable. A bug that fails 1% of the time is not. Increase the rate until the bug is debuggable.

Use sleeps and repeat loops only in the repro harness. Never use them in the fix.

### When you cannot build a loop

Stop and tell the user. List the methods that you tried. Ask the user for one of these:

- access to the environment that shows the bug
- a redacted captured artifact, for example a HAR file, a log dump, a core dump, or a screen recording with timestamps
- permission to add temporary production instrumentation

Do **not** form a hypothesis without a loop.

### Completion criterion: a tight loop that fails

Phase 1 is complete when you can name **one command**, for example a script path, a test command, or a curl call. You must **run it at least once** and show the command and its redacted output. The command must be:

- [ ] **Able to fail on this bug**: it runs the actual bug code path and asserts the **exact symptom of the user**. It fails on this bug and passes after the fix. "Runs without errors" is not sufficient.
- [ ] **Deterministic**: the same result on each run. For flaky bugs, a pinned, high reproduction rate.
- [ ] **Fast**: seconds, not minutes.
- [ ] **Agent-runnable**: you can run it without a human.

If you start to read code to build a theory before this command exists, **stop**. A jump to a hypothesis is the failure that this skill prevents. Without a command that can fail on the bug, do not start Phase 2.

## Phase 2: Reproduce and minimize

Run the loop. Watch it fail when the bug occurs.

Confirm these items:

- [ ] The loop shows the failure mode that the **user** described, not a different failure nearby. The wrong bug gives the wrong fix.
- [ ] The failure occurs again on many runs. For non-deterministic bugs, the rate is high enough to debug.
- [ ] You captured the exact symptom: error message, wrong output, or slow time. Later phases use it to prove the fix.

### Minimize

When the loop fails, shrink the repro to the **smallest scenario that still fails**. Remove inputs, callers, configuration, data, and steps **one at a time**. Run the loop again after each removal. Keep only the parts that cause the failure.

A minimal repro leaves fewer parts to suspect in Phase 3. It also becomes the clean regression test in Phase 5.

This step is complete when **each remaining part is necessary**: if you remove one, the loop passes.

Do not continue until you have reproduced **and** minimized the bug.

## Phase 3: Form hypotheses

Write **3 to 5 ranked hypotheses** before you test one of them. One hypothesis alone anchors you on the first plausible idea.

Each hypothesis must be **falsifiable**. State its prediction:

```text
If <X> is the cause, then <changing Y> will make the bug disappear / <changing Z> will make it worse.
```

If you cannot state the prediction, the hypothesis is only a feeling. Discard it or make it sharper.

**Show the ranked list to the user before you test.** The user often has domain knowledge that changes the order ("we deployed a change to #3"). The user can also know hypotheses that are already excluded. If the user does not reply, continue with your order.

## Phase 4: Instrument

Each probe must test one prediction from Phase 3. **Change one variable at a time.**

Tool preference:

1. **Debugger or REPL inspection**, if the environment supports it. One breakpoint is better than ten logs.
2. **Targeted logs** at the boundaries that separate the hypotheses.
3. Never "log everything and grep".

**Tag each debug log** with a unique prefix, for example `[DEBUG-a4f2]`. Then one grep finds all of them during cleanup.

**Performance regressions.** Logs are usually the wrong tool. Measure a baseline first, for example with a timing harness, `performance.now()`, a profiler, or a query plan. Then bisect. Measure first, fix second.

## Phase 5: Fix and regression test

Load `test-audit` before you write the regression test.

Write the regression test **before the fix**, but only at a **correct seam**. At a correct seam, the test runs the **real bug pattern** as it occurs at the call site. Some seams are too shallow, for example a test with one caller when the bug needs many callers. A regression test at such a seam gives false confidence.

**If no correct seam exists, that is a finding.** Record it. The architecture of the code prevents a test that locks down the bug.

If a correct seam exists:

1. Turn the minimal repro into a failing test at that seam.
2. Watch it fail. If you forced the failure with a change to code or a fixture, compare against a clean copy to prove that the change took effect.
3. Apply the fix.
4. Watch the test pass.
5. Run the Phase 1 loop again against the original scenario, before minimization.

If the fix does not pass after three attempts, follow the Toolkit rule: stop and report the evidence.

## Phase 6: Cleanup

Do these steps before you report that the work is complete:

- [ ] The original repro no longer fails. Run the Phase 1 loop again.
- [ ] The regression test passes, or you recorded that no correct seam exists.
- [ ] You removed all `[DEBUG-...]` instrumentation. Use `grep` on the prefix.
- [ ] You deleted the throwaway prototypes, the captured artifacts, and each temporary directory. You stopped each server and each `pg-test` fixture that you started.
- [ ] You stated the correct hypothesis in your report. If the user asked for a commit, also state it in the commit or pull request message.

If you stop before this phase, for example after three failed fix attempts, do the cleanup steps that still apply first. List each harness, log tag, artifact, server, and fixture that you keep, with its path or ID and the reason.
