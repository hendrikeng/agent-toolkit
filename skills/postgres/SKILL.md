---
name: postgres
description: >
  PostgreSQL rules for schemas, migrations, indexes, and SQL queries. Use
  automatically when a task creates or changes a PostgreSQL table, column,
  constraint, index, or migration, or writes SQL or a Kysely or Drizzle query
  for PostgreSQL. Not for audits of existing data access (/database-audit),
  other SQL engines, or code that only calls existing repository methods.
---

# Postgres

## Detect first

Before you write SQL or a migration, read the schema source and two recent migrations. Follow the identifier style, the key type, the tenant scope, the migration runner, and the server version of the repository. Repository rules take precedence over this skill.

## Migrations

- Never edit a migration that already ran. Add a new migration.
- On a table with live traffic, set `lock_timeout` before the DDL, for example `SET LOCAL lock_timeout = '5s'` in a migration transaction. A statement that waits longer for its lock then fails, and you can run it again.
- Use `CREATE INDEX CONCURRENTLY` on such a table. It cannot run inside a transaction block. Find out how the migration runner turns off its transaction for one migration. Outside a transaction, `SET LOCAL` has no effect. Run the statement on its own connection: run `SET lock_timeout = '5s'`, then the statement, and then close the connection. A pooled connection keeps the setting after a failed statement. If the runner cannot close the connection, run `RESET lock_timeout` in a cleanup step that also runs when the statement fails. A failed build leaves an index that is marked `INVALID`. Before you try again, drop it with `DROP INDEX CONCURRENTLY IF EXISTS <name>`. This statement follows the same rules: run it outside a transaction block, with `lock_timeout` on its own connection or with a cleanup step.
- Add a foreign key or check constraint as `NOT VALID`. Then run `VALIDATE CONSTRAINT` as a separate statement. The validation does not lock out concurrent updates.
- To make a column not null on PostgreSQL 18, add `CONSTRAINT <name> NOT NULL <column> NOT VALID`, and then validate it. Before PostgreSQL 18, a not-null constraint cannot be `NOT VALID`. Do these steps instead:
  1. Add `CHECK (<column> IS NOT NULL) NOT VALID`.
  2. Run `VALIDATE CONSTRAINT` on the check.
  3. Run `ALTER COLUMN <column> SET NOT NULL`. On PostgreSQL 12 and later, the valid check lets it skip the table scan.
  4. Drop the check.
- `ADD COLUMN` with a volatile default, for example `clock_timestamp()`, rewrites the table and its indexes. A stored generated column or an identity column also does. A non-volatile default does not.
- Backfill a large table in batches, each in a short transaction. Then run `ANALYZE` on the table.
- Rename or drop a column or a table in a separate release, after no deployed code uses it.
- Index each new foreign key that a join or an `ON DELETE` uses. PostgreSQL does not index the referencing columns.
- State how to reverse the migration.
- Test a migration only on a `pg-test` fixture.

## Types

- `timestamptz` for points in time.
- `text`, with a check constraint for a length limit or a fixed set of values.
- `numeric` or integer minor units for money. Never a floating-point type.
- `jsonb` for JSON data.
- On PostgreSQL 18, `uuidv7()` for a new uuid key. Otherwise use the key type of the repository.

## Queries

- Keep the tenant predicate in each query.
- Do not add an index without a query that needs it.
- With a transaction pooler, use `SET LOCAL` and `pg_advisory_xact_lock`. A session `SET` or a session advisory lock stays on the server connection, and the pooler gives that connection to other clients.

## References

Read a file when the task needs it. The files are Supabase text with Toolkit notes.

- `references/query-composite-indexes.md`: column order in multicolumn indexes
- `references/query-partial-indexes.md`: indexes for a filtered subset of rows
- `references/query-covering-indexes.md`: `INCLUDE` columns for index-only scans
- `references/advanced-jsonb-indexing.md`: GIN and expression indexes on `jsonb`
- `references/schema-data-types.md`: column types
- `references/schema-foreign-key-indexes.md`: indexes on foreign key columns
- `references/data-pagination.md`: cursor pagination instead of `OFFSET`
- `references/data-upsert.md`: `INSERT ... ON CONFLICT`
- `references/data-n-plus-one.md`: batch loads instead of one query for each row
- `references/lock-skip-locked.md`: queue processing with `SKIP LOCKED`
- `references/lock-deadlock-prevention.md`: a consistent lock order
- `references/lock-short-transactions.md`: short transactions and timeouts
