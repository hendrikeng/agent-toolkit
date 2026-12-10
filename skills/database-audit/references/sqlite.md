# SQLite

## Fixture

- For a plan-only check, open `:memory:` and apply the schema.
- For a measurement, build a database file from the schema files inside the work directory of the audit, for example `sqlite3 "$d/audit.db" < schema.sql`. The file goes away with the directory.
- Use a copy of an existing database file only when the user names the file and confirms that it holds no production data. Open the file read-only and copy it into the work directory, for example `sqlite3 -readonly <file> ".backup '$d/copy.db'"`. Measure on the copy only.

Run `ANALYZE` after you load data. Without it, the planner guesses table sizes.

## Plans

`EXPLAIN QUERY PLAN <statement>` shows the plan without running the statement. Look for `SCAN <table>` on a large table where you expect `SEARCH <table> USING INDEX`, and for `USE TEMP B-TREE FOR ORDER BY`.

## Facts that cause findings

- SQLite allows one writer at a time. A long write transaction blocks all other writers.
- In the default rollback journal mode, a writer also blocks readers. WAL mode (`PRAGMA journal_mode=WAL`) lets readers continue during a write. Find the mode that the app sets.
- Without `PRAGMA busy_timeout`, a second writer fails at once with `SQLITE_BUSY`. Make sure that the app sets a timeout.
- SQLite does not create an index on a foreign key column.
- SQLite does not enforce foreign keys unless each connection runs `PRAGMA foreign_keys = ON`. Make sure that the app or its driver does this.
- A transaction that starts with a read and then writes can fail with `SQLITE_BUSY` when it upgrades its lock. `BEGIN IMMEDIATE` takes the write lock at the start.
