# Fast and safe PostgreSQL tests

Use this for new database tests, and when database tests are slow. The goal is less repeated work with the same checks.

## 1. Measure first

Measure one typical test file and one full run. Split the time into these parts:

| Part | Question |
| --- | --- |
| Server | How long does a start take, and how many servers does one run start? |
| Schema | How long do all migrations take, and how often do they run? |
| Seed | Does each test build nearly the same rows again? |
| Test body | Is it waiting for PostgreSQL, or is it computing? |
| Reset and stop | How long does the cleanup take for each test and each file? |

Multiply each part by how often it runs. Fix the largest product. Do not start with a recipe.

If the schema costs only a few percent of the run, do not add a template. One project applied 63 migrations in 0.2 s, so a template would save nothing there. Its time was in seed data and in files that ran one after the other.

## 2. Choose by what the test changes

Take the first line that fits:

| The test | Use |
| --- | --- |
| checks the migrations | The real migrations, from the start or from the named version. Never a copy. |
| changes roles, server settings, or other server-wide state | Its own server, started from a copy of a prepared data folder |
| needs its own schema, or can break the data of other tests | Its own database, copied from a template database |
| changes only rows | One database for each test worker, with a reset of the changed tables |

A rollback is the fastest reset, but it is a weaker check. Deferred constraints, commit triggers, and `NOTIFY` do not run. Sequences and session locks keep their state. Use it only if the code under test never commits.

## 3. Rules for each choice

**One database for each worker**

- Reset only the tables that got rows. `TRUNCATE` on many empty tables is slow.
- Two workers never share a database. Roles, `pg_stat_activity`, and `pg_locks` belong to the whole server, so a test filters them by `current_database()`.

**Template database**

- The harness creates the databases with its own login. The role that the tests use keeps its restricted rights.
- Close all connections to the template before the copy.
- `CREATE DATABASE ... TEMPLATE` does not copy settings from `ALTER DATABASE ... SET` or grants on the database. Apply them again.
- Build under a temporary name, and rename at the end. A failed build then leaves no half template.
- With `fsync` on, `DROP DATABASE` waits until the server wrote all new files. With several shards, one drop took up to 38 s in one project.

**Copy of a prepared data folder**

This is one step of the fixture tool, not of each project, because the tool owns the port, the password, and the cleanup. On a Mac with the Toolkit, use `pg-test start --build-template`, `pg-test save-template <id> <key>`, and `pg-test start --template <key>`. They follow the rules below. The project supplies the key and runs its migrations. In CI on Linux, the project's own helper must follow the same rules.

- Run the migrations once, and stop the server in `fast` mode. A stop in `immediate` mode makes each copy start with a recovery.
- Do not run `VACUUM` or `ANALYZE` before the stop, unless the present setup does. They change the row estimates of the tables, so queries can get other plans than on a server that ran the migrations.
- Copy the folder without `postmaster.pid` and `postmaster.opts`. Give each copy its own port, socket folder, and password. The role that `pg-test` creates has no password in the prepared folder. Roles that the migrations create keep theirs, so use only test passwords.
- Refuse a folder with tablespaces, because their links point outside the copy.
- Do not use copies for tests of replication. All copies have the same system identifier.
- Counters in the statistics views start with the values of the template. Compare differences, not absolute values.
- A run never deletes a prepared folder that another run can use. Delete old folders by age.

**Any copy**

- Name it by a hash of everything that changes the schema or the first rows: all migrations, the files that they import, the lock file, and the helper itself. Add the exact PostgreSQL version and the platform for a data folder.
- In CI, build it once for each job, and do not cache it between runs. An old copy hides an error in a migration.
- If you build it from a dump or a squashed schema, one job compares it with the real migrations: tables, roles, grants, default rights, first rows, and extension versions.
- One job always runs the real migrations.

## 4. Seed data and parallel runs

- If most tests of a file build the same state, build it once for the file. Tests that only read share it. Tests that change it get a reset or their own copy.
- Run files at the same time when each worker has its own database. Stop at the count where the longest file sets the time, and split that file next.
- Look for fixed ports, shared temporary folders, and server-wide state before you run files in parallel.
- Fail the run if a test file did not run exactly once.

## 5. Settings of a throwaway server

- `fsync=off`, `synchronous_commit=off`, and `full_page_writes=off` are only for a server that the run creates and deletes. A data folder in memory has the same effect as `fsync=off`.
- They change the timing of commits. Do not use them for tests of locks, commit order, or durability. Search the repository for an earlier decision first.
- If tests fail only with these settings, a race is probable. Report it. Do not hide it with a setting.

## 6. Prove the change

- Run the old and the new form on the same commit. The list of tests and each result must be the same.
- Break one migration and one query on purpose. Both forms must fail.
- Run the files in random order, and run them with the highest number of workers.
- Report the time of each part before and after, and say on which machine you measured it.

## Measured examples

These numbers come from December 2026. They show the size of an effect and are not targets.

| Project type | Measured | Result |
| --- | --- | --- |
| 752 tables, tests change roles, about 330 servers in one run | Start 1.1 s and migrations 4.9 s on a Mac. On Linux with 2 CPUs, the migrations took 4.6 s, a copy of the 186 MB folder 0.06 s, and its start 0.1 s. | Copy of a prepared folder. The copy can take longer on a disk without cheap file clones. |
| 63 migrations, 55 files, one file at a time | Migrations 0.2 s, tests about 600 s | No template. Run files in parallel, and share seed data. |
| Template database, 3 shards | 1,580 s without shards, 642 s with 3 | Already good. One long seed test now sets the time. |
