# Toolkit additions to Ponytail Audit

These rules add to `SKILL.md`. The rule "No case, no finding" still applies.

## While you map

Note each rule that the code relies on but nothing enforces.
Examples: "an order has one invoice", "this job runs once", "this list is sorted".
A rule is enforced when a database constraint, a type, or a runtime check makes the wrong state impossible.
For each rule without enforcement, look for a path that breaks it.
If you find a path, report it as a normal finding. If you find none, do not report the rule.

## Also look for

Apply these when the expected load includes more than one process, a retry, or another service.

- The same write runs twice: a retry after a timeout, a job or webhook that arrives again, a double click. Make sure that the second run does no harm.
- One step changes two systems, for example the database and a payment provider, and fails between them. Find out which state remains.
- A call to another service has no time limit. Find out what happens to the callers when that service is slow or down.
- The code opens a connection, file, timer, or listener and does not close it when an error occurs.

For these findings, write the concrete case as steps in order: who does what, and where the second actor or the failure comes in.

## In the Fix part

If a fix changes stored data, a schema, or a public interface, say so in the Fix part.
Name what must be migrated and what breaks for existing callers or old data.

## Dead code

- If the project has a dead code check, for example Knip or Vulture, run it without its fix option. Do not download or add a tool. If the project has no check, say under `Not checked:` that the list is not complete.
- A search result or a tool result is a candidate, not a finding. Search the whole repository for each candidate, also when the audit has a smaller scope. Include raw SQL, scripts, configuration, framework files, and peer dependencies. Read the Git history.
- For dead code, the concrete case is the proof: the searches that you ran, and that they found no use.
- Never call these dead only because a search finds no use:
  - A public interface: a package export, an API route, a command, or a webhook
  - Code that runs rarely, for example a job or a year-end step
  - A database table or column, a migration, or code that reads old stored data
  - A rule for tax, filing, period locks, permissions, or the audit trail
  - Code that the program finds by name, for example in a registry or in the database
  - Code behind a flag or a setting
  - New code that can be unfinished work
- List these under `Ask the user:`, one line each, after the findings. Say if a missing connection can be the real problem.
- Report code that only tests call together with those tests.
- If only the `export` is unnecessary, give the count, not a finding.
- Put dead code that one commit can delete into one finding, and list its paths.
- In the Fix part, say: delete one finding in one commit, then run the tests and the build.
