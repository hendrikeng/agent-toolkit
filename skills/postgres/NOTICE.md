# Attribution

`SKILL.md` is written for the Toolkit and has no upstream.

The files in `references/` come from [`supabase/agent-skills`](https://github.com/supabase/agent-skills),
skill `supabase-postgres-best-practices`, at revision `c9be0e931b7930f7d02126d04774d904c381e7d7`
on 2026-12-10. The upstream skill is MIT licensed. See `LICENSE` in this directory.

## Local changes

- Copied 12 of the 34 upstream rule files. The upstream `SKILL.md`, its description, `CHANGELOG.md`, and the authoring files are not copied.
- Unchanged: `query-partial-indexes.md`, `query-covering-indexes.md`, `data-pagination.md`, `data-upsert.md`, `data-n-plus-one.md`, `lock-skip-locked.md`, `advanced-jsonb-indexing.md`.
- `query-composite-indexes.md`: a note on skip scan in PostgreSQL 18.
- `schema-data-types.md`: the key type follows the repository.
- `schema-foreign-key-indexes.md`: the catalog query is for a test fixture or for the owner, and it needs the column as the first index column.
- `lock-deadlock-prevention.md`: the server settings are removed.
- `lock-short-transactions.md`: the comment on `SET` and `SET LOCAL` is corrected.
- Not copied: the rules for row-level security, roles, connection settings, monitoring, partitioning, identifiers, primary keys, and full-text search. They depend on Supabase, on server configuration, or on a convention that a repository sets for itself.
