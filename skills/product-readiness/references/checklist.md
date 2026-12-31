# Operations and launch checklist

`assess` fills this checklist for the project. The readiness file records the counts for each section and only the items that are not ready. Each of these items has two fields:

- Exists: `yes`, `no`, or `not needed` (with the reason and who accepted it)
- Exercised: `yes` (with text evidence and date), `no`, or `not needed`

A control that exists but nobody exercised is not ready. Evidence is text: the command or action, the result, the commit SHA, and the date.

No agent writes to Production data. If an item needs Production, write the steps for the owner and record the result that the owner reports.

## Operate

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| O1 | Error tracking received a test error from the deployed app | Always | Event ID and time in the tracker | Worker batch |
| O2 | Logs can be searched by request ID | A server exists | One request traced from entry to response | Worker batch |
| O3 | A health alert reaches a named person | A service runs | Alert sent and received, with the time | Worker batch, owner confirms receipt |
| O4 | A backup exists, and a restore was rehearsed | Persisted data | Restore command, row counts, the age of the newest backup, the restore time, date | Worker batch on `pg-test` or Staging |
| O5 | A migration rollback or forward fix was rehearsed | Schema migrations | Commands and result on `pg-test` | Worker batch |
| O6 | A deploy rollback was tried | A deploy pipeline exists | Rollback on Staging, version before and after | Worker batch |
| O7 | A spending limit or alert is set | Paid hosting, APIs, or models | Limit value and where it is set | User decision |
| O8 | A named owner answers incidents | Always | Name and contact path in the project documents, and the 72-hour report path for a personal data breach (GDPR Article 33) | User decision |
| O9 | Each admin account of hosting, database, domain, Git, payment, and email uses multi-factor sign-in | Always | The owner reports the state of each account | User decision |
| O10 | A switch turns off each paid or external action | Paid or external actions | Switch name, and one test with the switch off | Worker batch |
| O11 | Failed jobs are visible, and a stuck queue sends an alert | Background jobs or queues | Where failed jobs show, and an alert sent and received | Worker batch |
| O12 | Staging and Preview are closed to the public and to search engines | Hosted test environments | Response without sign-in, and the robots rule | Worker batch |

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
| U10 | Sign-in, sign-out, and account recovery work, and the session lifetime is stated | User accounts | Walk with a new and a returning account | Worker batch |
| U11 | Bounces and complaints suppress further email, and marketing email has one-click unsubscribe | The product sends email | Suppression list after a test bounce, and the unsubscribe header | Worker batch |
| U12 | A failed payment, a cancellation, and a 3-D Secure payment behave as stated | The product takes money | Test card results for each case | Worker batch |

## Legal

The agent checks presence only. The owner or a counsel decides the content.

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| L1 | Privacy text | Personal data | URL or path | User decision |
| L2 | Terms | Public product | URL or path | User decision |
| L3 | Imprint | The law of the target market requires it | URL or path | User decision |
| L4 | Consent for cookies and tracking | Non-essential cookies or tracking | Banner behavior before and after consent | Worker batch, owner decides text |
| L5 | List of data processors, each with a signed agreement, the country, and the transfer basis | Third-party services handle personal data | Document path | User decision |
| L6 | Data retention rules | Personal data | Document path and the job that deletes | User decision |
| L7 | A data processing agreement and a list of security measures are ready for business customers | The product processes personal data for business customers | Document path | User decision |
| L8 | A contact for privacy requests exists and is answered | Personal data | Address, and a test message received | User decision |
| L9 | AI output is labelled as the EU AI Act requires | The product shows AI output to people in the EU | Where the label shows | User decision |
| L10 | A cancel button and a withdrawal function for consumer contracts | Consumers in the EU sign contracts online | URL or path | User decision |
| L11 | The accessibility duties of the German accessibility law (BFSG) for consumer services | Consumer services in Germany | Accessibility statement path | User decision |
| L12 | Invoices in the German e-invoice format | The product bills businesses in Germany | One invoice file and its format | User decision |

The dates when L9 to L12 apply come from memory, not from a source. Check them with the owner or counsel: L9 from August 2026, L10 from June 2026, L11 since June 2025, and L12 from 2027.

## Supply

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| S1 | Dependency vulnerability scan with the tool of the project | Always | Command, result, date | Worker batch |
| S2 | A lock file is committed and CI uses it | Always | Lock file path, CI install command | Worker batch |
| S3 | The runtime version is supported | Always | Version and its end-of-life date | Worker batch |
| S4 | One secret scan of the full Git history | Always | Command and result, without secret values | Worker batch, `security-audit` if hits |
| S5 | CI actions are pinned to a commit, and new package versions install only after a delay | Always | Workflow lines and the package manager configuration | Worker batch |
| S6 | CI runs for each change, and each required check really ran | Always | For each required check: the newest run with the result `success` or `failure`, and its date. If a check has only skipped or cancelled runs, `Exercised` is `no`, and the item stays open. A full local gate on the exact commit is evidence for that commit only. | Worker batch, `ci-audit` (B) if CI is slow, often red, or does not run |

## Accessibility

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| A1 | The accessibility tools of the project, or an external audit, cover each journey against WCAG 2.2 AA. `ui-audit a11y` is not a full audit. | A user interface | Tool output or audit report, date | `ui-audit` (B) or user decision |
| A2 | Each journey works with the keyboard only | A user interface | Walk record with the keyboard only | Worker batch |

## Frontend speed

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| F1 | Core Web Vitals meet LCP 2.5 s, INP 200 ms, and CLS 0.1 at the 75th percentile | A web interface | Before launch: lab values for LCP, CLS, and blocking time of each journey page. After launch: field values, also for INP, which a lab run cannot give. Date | Worker batch, `web-speed-audit` (B) if a page misses |

## Load

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| D1 | The expected load is recorded | Always | Users, requests, and data volume in the contract | User decision |
| D2 | A load test exists for the expected load | The expected load is above a single user | Command, environment, rate, p95, errors, and date, or `no`. A local run compares versions and does not prove production capacity. | Worker batch, `api-audit` (B) if slow |
| D3 | The plans and quotas of each provider cover the expected load | Paid or rate-limited providers | Plan, quota, and expected use for each provider | User decision |

## Public pages

Only for public sites.

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| P1 | Error pages (404 and 500) | Public site | URLs and status codes | Worker batch |
| P2 | Page metadata (title, description, preview image) and a sitemap | Public site | Values for each public page, and the sitemap URL if there are pages to index | Worker batch |

## Measurement

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| M1 | Events record each step of each journey | The contract names a success measure, and consent allows the events | Event names and one recorded walk | Worker batch |
| M2 | A feedback channel exists | Always | Where users send feedback, and who reads it | User decision |

## Launch

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| R1 | A launch plan names the first users and a stop condition | Always | Document path | User decision |
| R2 | A named person watches errors in the first week | Always | Name and the error view they watch | User decision |

## Project gates

| ID | Item | Applies when | Evidence | Route |
|---|---|---|---|---|
| X1 | Each gate that the project documents require, for example a source-rights approval or a provider certification | The contract lists them | As the project defines | As the project defines |
