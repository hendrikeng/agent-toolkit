# Operations and launch checklist

`assess` fills this checklist for the project. The readiness file records the status of each item in two fields:

- Exists: `yes`, `no`, or `not needed` (with the reason and who accepted it)
- Exercised: `yes` (with text evidence and date), `no`, or `not needed`

A control that exists but nobody exercised is not ready. Evidence is text: the command or action, the result, the commit SHA, and the date.

No agent touches Production data without the authorization of the owner. If an item needs Production, write the steps for the owner and record the result that the owner reports.

## Operate

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| O1 | Error tracking received a test error from the deployed app | Always | Event ID and time in the tracker | Worker batch |
| O2 | Logs can be searched by request ID | A server exists | One request traced from entry to response | Worker batch |
| O3 | A health alert reaches a named person | A service runs | Alert sent and received, with the time | Worker batch, owner confirms receipt |
| O4 | A backup exists, and a restore was rehearsed | Persisted data | Restore command, row counts, date | Worker batch on `pg-test` or Staging |
| O5 | A migration rollback or forward fix was rehearsed | Schema migrations | Commands and result on `pg-test` | Worker batch |
| O6 | A deploy rollback was tried | A deploy pipeline exists | Rollback on Staging, version before and after | Worker batch |
| O7 | A spending limit or alert is set | Paid hosting, APIs, or models | Limit value and where it is set | User decision |
| O8 | A named owner answers incidents | Always | Name and contact path in the project documents | User decision |

## Users and money

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| U1 | Email arrives, and SPF, DKIM, and DMARC pass | The product sends email | Headers of a received test email | Worker batch |
| U2 | A live payment succeeds | The product takes money | Payment ID from a real small payment, by the owner | User decision |
| U3 | An invoice is created and correct | The product bills | Invoice number and checked fields | Worker batch |
| U4 | Tax is correct for the target countries | The product bills | Test cases and the rule source | User decision |
| U5 | A refund path works | The product takes money | Refund ID from a test or a real refund | Worker batch |
| U6 | A user can delete the account | User accounts | Deletion run and the data that remains | Worker batch |
| U7 | A user can export the data | User accounts with personal data | Export file contents listed as text | Worker batch |
| U8 | The first run with an empty account works | Always | Journey walk with a new account | Worker batch |
| U9 | A support contact is visible and answered | Always | Where it is shown, and a test message received | User decision |

## Legal

The agent checks presence only. The owner or a counsel decides the content.

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| L1 | Privacy text | Personal data | URL or path | User decision |
| L2 | Terms | Public product | URL or path | User decision |
| L3 | Imprint | The law of the target market requires it | URL or path | User decision |
| L4 | Consent for cookies and tracking | Non-essential cookies or tracking | Banner behavior before and after consent | Worker batch, owner decides text |
| L5 | List of data processors | Third-party services handle personal data | Document path | User decision |
| L6 | Data retention rules | Personal data | Document path and the job that deletes | User decision |

## Supply

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| S1 | Dependency vulnerability scan with the tool of the project | Always | Command, result, date | Worker batch |
| S2 | A lock file is committed and CI uses it | Always | Lock file path, CI install command | Worker batch |
| S3 | The runtime version is supported | Always | Version and its end-of-life date | Worker batch |
| S4 | One secret scan of the full Git history | Always | Command and result, without secret values | Worker batch, `security-audit` if hits |

## Accessibility

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| A1 | The accessibility tools of the project, or an external audit, cover each journey. `ui-audit a11y` is not a full audit. | A user interface | Tool output or audit report, date | `ui-audit` (B) or user decision |

## Frontend speed

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| F1 | Core Web Vitals measured with the tool of the project | A web interface | Values for each journey page, date | Worker batch |

## Load

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| D1 | The expected load is recorded | Always | Users, requests, and data volume in the contract | User decision |
| D2 | A load test exists for the expected load | The expected load is above a single user | Command, result, date, or `no` | Worker batch, `database-audit` (B) if slow |

## Public pages

Only for public sites.

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| P1 | Error pages (404 and 500) | Public site | URLs and status codes | Worker batch |
| P2 | Page metadata (title, description, preview image) | Public site | Values for each public page | Worker batch |
| P3 | Sitemap | Public site with pages to index | URL | Worker batch |

## Measurement

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| M1 | Events record each step of each journey | Always | Event names and one recorded walk | Worker batch |
| M2 | A feedback channel exists | Always | Where users send feedback, and who reads it | User decision |
