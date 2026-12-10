# Worst-case data

This check feeds a piece of UI the realistic worst case for each value that it renders. It shows both the demo data and the worst case side by side, and it reports what broke. It does not redesign the component, judge its taste, or review its motion.

Think like the most difficult real user that the component will meet. Your name is Aleksandra Wiśniewska-Kowalczyk, the email of your colleague is `bartholomew.fitzgerald@northwind-industries-holdings.example.com`, your intern is called Jo, and your workspace has 1,284 members. Each of these people exists in production somewhere. The UI was designed against "Jane Doe, jane@acme.com, 12 members".

Demo data is usually chosen, often without intent, to make the design look good: names that fit on one line, counts without a separator, and each optional field filled in. This check undoes that choice, one field at a time.

There are two failure modes. The worse one is nonsense data. `"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"` and names with 5,000 characters prove nothing, and the designer correctly says "that never happens". Each worst-case value is something that a real user can produce, or the longest value that the backend accepts. The second one is to stop at long text. Long names are the obvious break. The breaks that ship are the short name that leaves an orphaned dash, the missing avatar, the count of exactly 1 ("1 members"), the empty list, and the translated badge.

## Rules

1. Use plausible or schema-backed values, never random ones. Each value is a realistic example (a real naming pattern, a real email shape) or the actual limit from the validation schema, the database column, or the API contract. If you find no limit, that is a finding: write "no limit found" and test something long but believable.
2. Change the data, not the component. The worst case enters through the same boundary as the demo data: the fixture, the mock, the props, or the API stub. Never edit markup or CSS by hand to cause a break. That tests your edit, not the component.
3. Use one dataset for many failures. One worst-case dataset hits each catalog row that applies to the component at the same time. Spread the failures across rows (row 1 has the long name, row 2 the long email, row 3 the one-letter name), as real data does.
4. The worst-case view is dev-only. It never ships to production.
5. Report before you fix. Some breaks are design decisions (truncate or wrap? hide the role or show a placeholder?). List them all with a fix each, then stop.
6. Use demo data on a local or test environment only.

## Phase 1: Map the surface

Read the component and list each value that it renders, with its source:

| Field | Source | Type | Limit | Optional? |
| --- | --- | --- | --- | --- |
| `name` | `member.name` | string | 255 (`schema.ts:14`) | No |
| `email` | `member.email` | string | none found | No |
| `role` | `member.title` | string | 120 | Yes |
| `status` | enum | `active` / `invited` / `expired` | none | No |
| `count` | `workspace.memberCount` | int | none | No |

Include the values that people forget: counts in headers, relative timestamps, badge and status text, button labels from data, tooltips, avatar images, and the list itself (its length is a value too).

Look up the limits in the validation schema (Zod, Yup, Valibot), the database migrations, the API types, and the `maxLength` attributes of forms. Note where the frontend and the backend disagree. If an input of 50 characters saves to a column of 255 characters, something longer arrives one day, through an import or the API.

This phase is complete when each rendered value is in the table with a source and a limit, or "no limit found".

## Phase 2: Build the worst case

For each field, pick values from [break-ui-catalog.md](break-ui-catalog.md). It covers text, identifiers, numbers, collections, time, media, states, and environment, with the values that break things and the reason.

Build one worst-case fixture next to the existing demo data, with exactly the same shape (same type, same file conventions). The first rows of a list matter most, because they are on screen. Spread the failures across them. Do not put all of them in row 1.

Also cover the cases that do not fit in one dataset:

- Empty: zero items and the no-results state.
- One: a single item, and each count at exactly 1 (plurals).
- Huge: the realistic upper limit for the list length. For an unpaginated list, use 1,000 or more rows. That is a performance break as well as a visual one.

## Phase 3: Show the worst case

Swap the fixture at the data boundary (rule 2). Use the first option that fits:

- If the project has Storybook, write a worst-case story next to the existing stories of the component. Use the same args or fixtures as the demo story. Add stories for Empty, One, and Huge.
- If the project has a dev server and no Storybook, add a dev-only toggle. Read a `?data=worst` URL parameter where the code selects the fixture, and gate it behind the dev environment (for example `import.meta.env.DEV` in Vite or `process.env.NODE_ENV !== 'production'`). Put a small segmented control labeled Demo / Worst case / Empty / One / 1,000 rows at the bottom center of the viewport. Keep it plain: a gray track, a white pill on the active segment, the system font, and no animation on the content. The selection stays in the URL, so a reload keeps it.
- If there is no project, write one HTML file with the component and all datasets inline, in the temporary directory of the audit.

Remove the toggle, the stories, and the fixtures before any commit, unless the user says to keep them. They are a good regression test, so ask.

This phase is complete when each state renders its fixture and a reload keeps the selection.

## Phase 4: Break it

Look at the worst case and search for each failure signature below. Check it in these conditions:

- At the real container width of the component (a list in a sidebar is not a list on a full page), then at 320px and at the widest layout that it supports.
- With browser zoom at 200% (or a larger root font size), because text grows and boxes do not.
- In dark mode and with `dir="rtl"` on a wrapper, if the product supports them.

If you have browser tools, take temporary screenshots of each state at each width and compare them. If you do not, reason from the CSS and say which findings you saw and which you inferred.

### Failure signatures

The cause in the middle column is almost always the cause.

| What you see | Cause | Fix |
| --- | --- | --- |
| Avatar or icon squished into an oval or pill | Flex child shrinking | `flex-shrink: 0` on the avatar, icon, and any fixed-size box |
| Text overflows its box instead of wrapping or truncating | Flex/grid child has `min-width: auto` | `min-width: 0` on the text column (`minmax(0, 1fr)` in grid) |
| Email or URL runs past the edge | No break opportunities in the string | `overflow-wrap: anywhere` on that element |
| Trailing action (••• menu, button) pushed off-screen or clipped | Middle content took all the space | `min-width: 0` on the middle, `flex-shrink: 0` on the action |
| Badge wraps onto two lines | Badge allowed to shrink | `white-space: nowrap; flex-shrink: 0` on the badge, and decide what yields instead |
| Avatar centered against a three-line name looks adrift | `align-items: center` on rows of varying height | Top-align (`align-items: flex-start`) once text can wrap |
| Last row cut off at a hard edge mid-glyph | Fixed-height container with no fade or scroll affordance | Visible scrollbar or a fade mask, and ensure `overflow` is intended |
| Long word breaks mid-word in a heading | `word-break: break-all` | `overflow-wrap: anywhere` breaks only when it has to |
| Wrong initials (`"CI"` for "… Montgomery III", `"�"` for an emoji-first name) | `.split(' ')[0][0]` style code | Initials from grapheme clusters (`Intl.Segmenter`), first + last word skipping suffixes (Jr, Sr, II, III), fallback icon |
| Orphaned dash placeholder or empty line where the role was | Placeholder rendered for a missing optional field | Omit the line, or reserve its height intentionally |
| "1 members", "0 member" | Hardcoded plural | `Intl.PluralRules`, or separate strings per count |
| Numbers jitter when they update, columns misalign | Proportional figures | `font-variant-numeric: tabular-nums` |
| `1284`, `1,284.000000001`, `NaN`, `undefined` | Raw number rendered | `Intl.NumberFormat` with the user's locale; guard null |
| Long translated button label overflows | Fixed-width button | Width from content with `min-width`, never a fixed `width` |
| Diacritics or tall scripts (Vietnamese, Thai) clipped top or bottom | Tight `line-height` with `overflow: hidden` | Looser `line-height` or no clipping on text boxes |
| Broken-image icon in the avatar | No `onError` fallback | Fall back to initials; `object-fit: cover` for any aspect ratio |
| Truncated text with no way to read it | `text-overflow: ellipsis` and nothing else | `title` attribute or a tooltip, and the full value elsewhere (detail view) |
| Scrolling 1,000 rows stutters | Every row rendered | Virtualize, or paginate, and say which |
| Content renders raw `<b>`, `&amp;`, or `**text**` | Wrong escaping layer | Escape once, at render; never `dangerouslySetInnerHTML` or `v-html` with user data |

### Truncate, wrap, or clamp

Each long string forces this choice. Make it per field, not globally:

- Wrap text that the user needs in full to identify something: names, and titles in a detail view. Two lines are usually fine. Four lines mean that the column is too narrow.
- Truncate at the end for secondary metadata where the start carries the meaning: role, description, preview of the last message. Always give a way to see the full value.
- Truncate in the middle when items differ at the end: file names (`Q3-report…v12-final.pdf`), emails with the same long domain, paths, and hashes. End truncation makes them identical.
- Clamp multi-line previews in cards (`-webkit-line-clamp: 2` with `display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden`, Tailwind `line-clamp-2`), so that card heights stay predictable.
- Never truncate numbers, amounts, dates, or anything that the user compares. Give them the room.

This phase is complete when you tried each catalog row that applies, checked each width and environment above, and each break has a signature, a cause, and a fix.

## Report

Map the severities of this check to the audit table: Broken (content unreadable, action unreachable, wrong data) is High. Ugly (readable but visibly wrong) is Medium. Fragile (fine now, one realistic step from a break: no limit, no fallback) is Low. Put the worst-case value in the "What happens" cell, and the `file:line` of the fix in the Fix cell.

Breaks with more than one correct answer go to "Decisions for you": truncate or wrap for a field, what an empty role shows, if a list of 1,000 rows paginates or virtualizes. The worst cases that the component already handles go to "Held up".

When the user chooses fixes, apply them with the conventions and tokens of the project. Then go through each state again, also Demo, because a fix for the worst case must not break the demo. Make sure that each fixed break is gone.

Name the break, show the value that caused it, and give the fix. The component is not badly built. It was built against kind data, as almost everything is. If a field does not break, say so.
