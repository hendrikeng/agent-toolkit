# Attribution

Vendored from [`emilkowalski/skills`](https://github.com/emilkowalski/skills) at revision `5feb47473c2b4f0b160c7d82f5361e0669e6864f` on 2026-12-10. Current reviewed pin: `3ee2f065beba5b627beba0217d79d17b9c2a8423`, reviewed on 2026-12-31. That revision merges `animate` into `emil-design-eng`, and `review-animations`, `interrupt-ui`, `remove-animations`, `find-animation-opportunities`, and `animation-performance` into `improve-animations`. The Toolkit keeps its file layout and takes over only the fixes: the flick rule, the unnamed transition property, the interruption and closed-element checks, the checks of a proposed fix, and the `font:` note for `tabular-nums`. The flick limits for one move are 0.5px/ms forward and 0.2px/ms back, not the upstream 0.11px/ms, which reacts to a wobble of the finger. The pin before it was `82d613b20ae1ef6e8c1951232d8f8edabf784f95`. That revision adds `ui-research`, which UI Craft vendors as `references/ui-research.md`, writes the ZWJ emoji in the break-ui catalog as escapes, and removes images and hidden characters. The pin before it was `8660acef2380863cd8a6f40febd208e4f396d0d2`. That revision adds an aiforui.dev link to each skill, adds evals outside the skill directories, and changes the greeting rule of `pick-ui-library` and `review-animations`. The Toolkit removed those greetings and does not copy the links or the evals, so no content changed. The previous pin `17a34418ac3085aa806f09be5669100ad13117a5` removes emphasis words such as "ONE", "REQUIRED", and "Critical", and the subagent count table of `improve-animations`. The Toolkit text already has neither, so no content changed.

The upstream skills are MIT licensed. See `LICENSE` in this directory.

## Merged upstream files

The source names are the paths at the pin `82d613b20ae1ef6e8c1951232d8f8edabf784f95`, before upstream merged the animation skills.

| Toolkit file | Upstream source |
| --- | --- |
| `SKILL.md` | New. It runs the checks below and merges their output formats into one ranked table |
| `references/break-ui.md` | `break-ui/SKILL.md` |
| `references/break-ui-catalog.md` | `break-ui/CATALOG.md` |
| `references/layout-shift.md` | `fix-layout-shift/SKILL.md` |
| `references/layout-shift-catalog.md` | `fix-layout-shift/CATALOG.md` |
| `references/interrupt-ui.md` | `interrupt-ui/SKILL.md` |
| `references/review-animations.md` | `review-animations/SKILL.md`, the parts of `review-animations/STANDARDS.md` that are not in `ui-craft`, and the hunt lists of `improve-animations/AUDIT.md` |
| `references/remove-animations.md` | `remove-animations/SKILL.md` |
| `references/find-animation-opportunities.md` | `find-animation-opportunities/SKILL.md` |

The mobile web check uses `skills/ui-craft/references/mobile-native.md` (upstream `mobile-native`) and does not copy it. The values of `review-animations/STANDARDS.md` are in `skills/ui-craft/SKILL.md` and its references.

## Upstream skills not vendored

- `write-swift`: no Toolkit project uses Swift.
- `ask-sonner`: no current Toolkit project uses Sonner. Sonner stays the React pick for toasts in `skills/ui-craft/references/libraries.md`.
- `ask-emil`: the routing table of `ui-craft` and the mode table of this skill replace this router.
- `learn-taste`, `prototype`, and `improve-animations`: they conflict with Toolkit rules or roles. They write design rule files, build several unrequested versions, or write plans for other agents. The hunt lists of `improve-animations/AUDIT.md` are in `references/review-animations.md`.

`pick-ui-library` is vendored in `ui-craft` as `skills/ui-craft/references/libraries.md`.

## Local changes

- The frontmatter has `disable-model-invocation: true` and the description prefix "Invoke only when the user explicitly requests it." The skill loads only on an explicit request (`/ui-audit`). Upstream loads most of these skills automatically.
- Seven upstream skills become one audit with the modes `all`, `data`, `motion`, `mobile`, `a11y`, and `text`. All checks report into one ranked findings table with the severities High, Medium, and Low, then stop and wait for "fix all" or "fix 1, 3". Upstream `fix-layout-shift`, `interrupt-ui`, and `remove-animations` edit code before they report.
- `break-ui`: the worst case appears in a Storybook story where the project has Storybook, and in a dev-only toggle otherwise. The toggle, the stories, and the fixtures go before any commit unless the user keeps them.
- `fix-layout-shift`: the harness uses the existing `@playwright/test` of the project through `createRequire`. It never runs `npm i -D playwright-core` and never installs ffmpeg or browsers. The harness, the session state, and the captures live in a `mktemp -d` directory outside the repository, which the audit removes at the end. Before and after results are shift counts and CLS as text, not side-by-side videos. Temporary screenshots replace the videos for visual checks.
- All checks use demo data on local or test environments only. Screenshots and videos are temporary and never committed. Paseo browser tools cannot throttle the network or disable the cache, so throttled measurements use Playwright.
- `review-animations`: findings are advice. Project decisions with a documented reason stay. Project rules that block a better result go to a "Rule changes" section. A finding whose fix needs a rule change has a "Needs rule change" mark, and `fix all` does not apply it until the user approves the rule change. The "Block" and "Approve" verdict is replaced by severity levels.
- The `a11y` mode is new. It runs the accessibility tools that the project already has and a few manual checks. It installs nothing.
- The `text` mode is Toolkit text, not from `emilkowalski/skills`. It uses `skills/ui-craft/references/ui-text.md`.
- The `visual` mode and the visual details check are Toolkit text, not from `emilkowalski/skills`. They use `skills/ui-craft/references/visual-details.md`.
- Proposals are numbered P1, P2, and so on. The reply `fix all + proposals` or `P<n>` builds them. Upstream proposals stay read-only.
- The Toolkit review policy does not change. This skill is not a code review.
- Vue equivalents (`<Transition>`, `<TransitionGroup>`, `@after-leave`, `v-if`, `v-html`) are added to the search lists and fixes.
- The persona lines ("I'm ready to ...") and the "Initial Response" sections are removed. Links to skills that are not vendored are removed. Links point to the new reference paths.
- An em-dash in a catalog file name became an en-dash, and the orphaned placeholder row describes the dash in words. No other value changed.
- The prose follows the Toolkit Simple English rules. Code blocks, CSS values, and identifiers stay as upstream wrote them.
