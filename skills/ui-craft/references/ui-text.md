# UI text

Use this reference when you write or review the text of an interface: labels, subtitles, helper text, empty states, status badges, tooltips, and errors. The short rules are in the "UI text" section of [SKILL.md](../SKILL.md).

## Three tests

1. Delete test: remove the text in your head. If the user loses no fact that the screen does not already show, delete it.
2. Label-only default: start each control and each section with its label only. A label is a noun, a verb, or a verb and a noun: "Projects", "Save", "Add project". Add more text only when a test or the keep list below asks for it.
3. One surface, one signal: a fact appears once on a surface. If the title, a badge, and a subtitle say the same thing, keep the strongest one.

## Remove list

| Pattern | Example | Do instead |
| --- | --- | --- |
| Self-narration | "Here you can see all your invoices." | Delete. The title "Invoices" and the table carry it. |
| Implementation words | "Synced via webhook", "Powered by AI search" | Delete, or name the result for the user: "Updated 2 min ago". Keep a name that the user chooses or needs: "Sign in with Google", "Export as PDF". |
| Echo subtitles and stacked text | Title "Team", subtitle "Manage your team" | Keep the title only. Do not stack a title, a subtitle, and an intro line. |
| Empty-state essays and praise | "You're all caught up! Great job keeping things tidy." | "No open tasks" and one action, if an action exists. |
| Normal-state status | A green "Connected" badge on each healthy row | Show a badge only when a row is not normal: "Disconnected". |
| Obvious helper text | "Enter your email address" under the label "Email" | Delete. |
| "X shows here once Y" lines | "Your reports will appear here once you create one." | "No reports" and a "New report" button. |
| Tooltips that repeat the label | A "Delete" button with the tooltip "Delete" | Delete the tooltip. An icon-only button keeps its accessible name. |

## Keep list

Keep text that gives the user a fact that the screen does not show:

- The result of an action that cannot be undone: "A sent invoice cannot be unsent."
- A frame of reference that the user cannot guess: "All times Hamburg time."
- A limit or a format: "Max 25 MB", "PDF or PNG".
- Who can see something: "Only your team sees this."
- The reason for a disabled control: a disabled "Send" button with "Add a recipient first".
- A status that is the data: "Draft", "Live", "Overdue".
- The definition of a metric on a report: "Revenue excludes VAT and refunds."
- Disclosure that a law or a policy requires, for example a mark on AI output.
- Legal and consent text.
- Short feedback for a user action that the screen does not show: "Copied", "Saved".

## Empty states

Each empty state is one short line, and one action if the user can act:

| Case | Text | Action |
| --- | --- | --- |
| Nothing yet | "No projects" | "New project" |
| No match for a search or a filter | "No results for 'acme'" | "Clear filters" |
| No access | "You do not have access to billing" | Name who can grant it, if the app knows |

On the first run of a feature, one sentence that says what the feature does is allowed. Remove it when the first item exists.

## Errors

An error says what failed, what is true now, and the next step: "Payment failed. Your card was not charged. Try another card." Do not apologize, and do not blame the user. Do not show a stack trace or an internal code as the main text.

## Accessibility

- Never remove an accessible name: a form label, an `aria-label`, alternative text, or screen-reader text.
- Do not move deleted narrative text into screen-reader-only text or a tooltip. It costs attention there too.
- If the visible text that you delete was the accessible name of a control, add an `aria-label` with the short name.
- A placeholder does not replace a label.

## Translated text

- Edit the message catalog of the project, not a hard-coded string.
- When you delete a message, remove its key in every locale file.
- Do not build a sentence from string pieces. Use one message with placeholders, so that each language can change the word order.
- Leave room for longer languages. German text is often much longer than English.

## Project rules and tests

If a project rule, a design document, or a guard test requires a text, the text is a project rule. Follow guard rule 1 of [SKILL.md](../SKILL.md): keep it during the task and report a better rule. If you change a text, update each test that finds an element by that text. Prefer a role and an accessible name in the test.

## Review format

Report each text change as a row:

| Before | After | Why |
| --- | --- | --- |
| "Here you can manage your team members." | Delete | Repeats the title "Team" |
| "Click Save to apply your changes" | Delete | Explains an obvious control |
| "Delete" | "Delete. A deleted invoice cannot be restored." in the confirm dialog | Keep list: the action cannot be undone |
