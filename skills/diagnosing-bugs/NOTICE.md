# Attribution

Vendored from [`mattpocock/skills`](https://github.com/mattpocock/skills), skill `diagnosing-bugs`, at revision `9169c92c5e536f285f006f878095963b4afc675e` on 2026-12-08.

The upstream skill is MIT licensed. See `LICENSE` in this directory.

Local changes:

- The frontmatter has `disable-model-invocation: true` and the description prefix "Invoke only when the user explicitly requests it." The skill loads only on an explicit request (`/diagnosing-bugs`). Upstream loads it for each report of a broken, failing, or slow item.
- The `GLOSSARY.md` and ADR line is removed.
- `scripts/hitl-loop.template.sh` and `agents/openai.yaml` are not copied. The script waits for terminal input that an agent shell does not give the user. The Toolkit version asks the user to do the steps and paste the redacted output.
- One line points to the Toolkit rules for temporary directories, service and database tests, heavy commands, and the sandbox.
- The headless browser item points to the trace commands and the trace guide that the installed Playwright ships.
- Sleeps and repeat loops are only for the repro harness, never for the fix.
- Phase 5 loads `test-audit` and follows the Toolkit rule to stop after three failed fix attempts.
- Phase 6 states the hypothesis in a commit message only if the user asked for a commit. It also removes captured artifacts and temporary directories, stops servers and `pg-test` fixtures, and runs the cleanup on an early stop.
- The prose follows the Toolkit Simple English rules. Code, the hypothesis format, and the `[DEBUG-...]` prefix stay as upstream wrote them.
