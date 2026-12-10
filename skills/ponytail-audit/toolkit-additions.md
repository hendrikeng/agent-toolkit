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
