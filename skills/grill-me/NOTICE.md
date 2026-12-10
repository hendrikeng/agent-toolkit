# Attribution

Vendored from [`mattpocock/skills`](https://github.com/mattpocock/skills), skills `grill-me` and `grilling`, at revision `de544d8daf3a6da0c6e55fee8b0c136bef0b1b8e`. The first pin was `9169c92c5e536f285f006f878095963b4afc675e` on 2026-12-08.

The upstream skills are MIT licensed. See `LICENSE` in this directory.

Local changes:

- This skill merges upstream `grill-me` and `grilling`. Upstream `grill-me` only calls `grilling`.
- The frontmatter has `disable-model-invocation: true` and the description prefix "Invoke only when the user explicitly requests it." The skill loads only on an explicit request (`/grill-me`).
- Upstream sends a sub-agent to find facts. The Toolkit version tells the agent to find facts itself, because only an Orchestrator can delegate.
- The agent finishes all lookups before it asks a round.
- The prose follows the Toolkit Simple English rules. The round format stays as upstream wrote it.
- `agents/openai.yaml` is not copied.
