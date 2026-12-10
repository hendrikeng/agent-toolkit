# MySQL and MariaDB

## Measurement

The Toolkit has no disposable MySQL helper. Measure only on a new instance that the audit starts from a test service in a Docker Compose file of the repository, and only after the user agrees. Never connect to an instance that already runs. Start the service under a new Compose project name, for example `docker compose -p "dbaudit-$$" --env-file /dev/null up -d <service>`. Then it gets its own containers and volumes, and Compose does not load `.env`. Do not start a service that has a bind mount, an external volume, a `container_name`, or an `env_file`. Remove it with `docker compose -p <the same name> down -v`. If the repository defines no such service, do the audit from code and mark each finding `read from code`.

## InnoDB facts

- The primary key is the clustered index. Each secondary index stores the primary key, so a wide primary key makes each index larger.
- A random primary key, such as a random UUID, inserts rows at random places in the clustered index. Prefer a sequential key or a time-ordered UUID.
- InnoDB needs an index on each foreign key column and creates one if none exists. Do not report a missing foreign key index for InnoDB tables.
- The default isolation level is `REPEATABLE READ`. A locking read or an update with a range condition takes gap locks. Without a matching index, it can lock many more rows than it changes. Look for deadlocks between inserts and range updates.

## Plans

- MySQL 8.0.18 and later: `EXPLAIN ANALYZE` runs the statement and shows the actual rows and times.
- MariaDB: `ANALYZE FORMAT=JSON` runs the statement and shows the actual rows.
- Both run the statement. For a write, wrap it in a transaction and roll it back, and only on the new instance.
- MySQL `EXPLAIN ANALYZE` does not accept `INSERT` or a single-table `UPDATE` or `DELETE`. Use `EXPLAIN` for those.
- `EXPLAIN` without `ANALYZE` does not run the statement. Use it when you cannot measure.
- Look for `type: ALL` (a full table scan), `Using filesort`, and `Using temporary` on large tables.

## Schema changes

Online DDL can add many indexes without a long write lock. Name the clauses in the rollout note, for example `ALGORITHM=INPLACE, LOCK=NONE`. If the engine cannot do the change online, the statement fails instead of taking a lock. For a very large table, the owner can use a tool such as `gh-ost` or `pt-online-schema-change`.

## For the owner to run

The agent never runs these.

```sql
-- Slowest statement patterns by total time. Needs performance_schema.
SELECT DIGEST_TEXT, COUNT_STAR, ROUND(SUM_TIMER_WAIT / 1e12, 1) AS total_s, SUM_ROWS_EXAMINED, SUM_ROWS_SENT
FROM performance_schema.events_statements_summary_by_digest ORDER BY SUM_TIMER_WAIT DESC LIMIT 20;
```

MariaDB turns `performance_schema` off by default. If it is off, ask the owner for the slow query log instead. On MySQL, the `sys` schema has the view `sys.schema_unused_indexes`. It counts only since the last server restart.
