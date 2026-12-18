# PostgreSQL

## Fixture with pg-test

`pg-test start` creates a disposable PostgreSQL 18 cluster and returns a URL once. Use the least-privileged profile:

| Profile | Use it when |
| --- | --- |
| `start` | The schema needs no roles. This is the default. |
| `start-migration` | The migrations create roles. |
| `start-admin` | The migrations or the tests need `BYPASSRLS`. |

Limits of the fixture:

- It is PostgreSQL 18 only. If the project runs another major version, say so next to each plan. Planner behavior can differ between versions.
- The server keeps the default settings, for example for memory, except `max_locks_per_transaction = 256`. To change a setting, use `pg-test start --set name=value`. Compare plans and relative times, not absolute times with production.
- `pg_stat_statements` and `auto_explain` need `shared_preload_libraries` or a superuser, so they are not available. Run `EXPLAIN` on each statement instead.
- The role `toolkit_test` owns the database `toolkit_test` and is not a superuser. It can create only trusted extensions, and only those that the local server has installed. If the schema needs another extension, report the measurement as not done.
- The URL connects only through `127.0.0.1`. Keep it in the shell of the test process. Never write it to a file in the repository.

Run `pg-test stop <id>` when you finish, also after a failure.

## Synthetic data

Use `generate_series` and `random()` to load rows. Make the data skewed like real data: a few large tenants, many small ones, and old rows that most queries skip. Then run `ANALYZE`.

## Plans

- Use `EXPLAIN (ANALYZE, BUFFERS)` for reads. Compare estimated rows with actual rows. A large difference means stale or missing statistics.
- `EXPLAIN ANALYZE` runs the statement. For a write, use this form, and only on the fixture:

```sql
BEGIN;
EXPLAIN (ANALYZE, BUFFERS) UPDATE ...;
ROLLBACK;
```

- Look for a `Seq Scan` on a large table with a selective filter, a `Sort` that a matching index can remove, and a `Nested Loop` with a large outer row count.

## Indexes

- PostgreSQL does not create an index on a foreign key column. Look at each foreign key that a join or an `ON DELETE` uses.
- A partial index (`WHERE deleted_at IS NULL`) fits a query that always filters the same way. The query must repeat the same predicate.
- An expression index (`lower(email)`) fits a query that filters on that expression.
- `CREATE INDEX CONCURRENTLY` does not block writes, but it cannot run inside a transaction. Many migration runners wrap each migration in a transaction. Find how the runner of the repository turns that off for one migration, and name it in the rollout note.

## Poolers

- PgBouncer in transaction mode gives each transaction a different server connection. Session state does not survive: `SET`, advisory locks held across transactions, `LISTEN`, and temporary tables. A temporary table with `ON COMMIT DROP` works, because it ends with its transaction. Named prepared statements need PgBouncer support for them. Read the PgBouncer version and its configuration.
- Session mode keeps one server connection for each client. Then the pool size of the app counts directly against `max_connections`.

## For the owner to run

These statements read statistics only. Give them to the owner. The agent never runs them.

```sql
-- Slowest statements by total time. Needs the pg_stat_statements extension.
SELECT calls, round(total_exec_time) AS total_ms, round(mean_exec_time::numeric, 1) AS mean_ms, rows, left(query, 200) AS query
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 20;

-- Indexes with no scans since the last statistics reset, largest first.
SELECT schemaname, relname, indexrelname, idx_scan, pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM pg_stat_user_indexes WHERE idx_scan = 0 ORDER BY pg_relation_size(indexrelid) DESC LIMIT 20;

-- Tables with many sequential scans.
SELECT relname, seq_scan, idx_scan, n_live_tup FROM pg_stat_user_tables ORDER BY seq_scan DESC LIMIT 20;

-- When the statistics were last reset.
SELECT stats_reset FROM pg_stat_database WHERE datname = current_database();
```

An index for a primary key or a unique constraint is necessary even with zero scans. It enforces the constraint. Do not report it as unused.

Statistics are separate on each replica. An index with no scans on the primary can still serve reads on a replica. Ask the owner to run the index query on each server.
