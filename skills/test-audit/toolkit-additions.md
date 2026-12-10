# Toolkit additions to Test Audit

## Playwright traces

For a failed Playwright test with a trace, run `npx --no-install playwright trace --help`. If it lists `open` and `actions`, inspect the trace: `open <trace.zip>`, `actions --errors-only`, `action <id>`, `snapshot <id>`, `requests --failed`, `console --errors-only`, `close`. The full guide is `lib/tools/skills/playwright-trace/SKILL.md` in the installed `playwright-core`. If the command is missing, read the error context and the HTML report. Do not upgrade Playwright or install its skills for this.
