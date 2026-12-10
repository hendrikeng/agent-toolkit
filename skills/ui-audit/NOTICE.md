# Attribution

Vendored from [`emilkowalski/skills`](https://github.com/emilkowalski/skills) at revision `5feb47473c2b4f0b160c7d82f5361e0669e6864f` on 2026-12-10.

The upstream skills are MIT licensed. See `LICENSE` in this directory.

## Merged upstream files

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
- `ask-sonner`: no Toolkit project uses Sonner.
- `ask-emil`: the routing table of `ui-craft` and the mode table of this skill replace this router.
- `learn-taste`, `pick-ui-library`, `prototype`, and `improve-animations`: they conflict with Toolkit rules or roles. They write design rule files, add dependencies, build several unrequested versions, or write plans for other agents.

## Local changes

- The frontmatter has `disable-model-invocation: true` and the description prefix "Invoke only when the user explicitly requests it." The skill loads only on an explicit request (`/ui-audit`). Upstream loads most of these skills automatically.
- Seven upstream skills become one audit with the modes `all`, `data`, `motion`, and `mobile`. All checks report into one ranked findings table with the severities High, Medium, and Low, then stop and wait for "fix all" or "fix 1, 3". Upstream `fix-layout-shift`, `interrupt-ui`, and `remove-animations` edit code before they report.
- `break-ui`: the worst case appears in a Storybook story where the project has Storybook, and in a dev-only toggle otherwise. The toggle, the stories, and the fixtures go before any commit unless the user keeps them.
- `fix-layout-shift`: the harness uses the existing `@playwright/test` of the project through `createRequire`. It never runs `npm i -D playwright-core` and never installs ffmpeg or browsers. The harness, the session state, and the captures live in a `mktemp -d` directory outside the repository, which the audit removes at the end. Before and after results are shift counts and CLS as text, not side-by-side videos. Temporary screenshots replace the videos for visual checks.
- All checks use demo data on local or test environments only. Screenshots and videos are temporary and never committed. Paseo browser tools cannot throttle the network or disable the cache, so throttled measurements use Playwright.
- `review-animations`: findings are advice. Project decisions with a documented reason stay. Project rules that block a better result go to a "Rule changes" section. The "Block" and "Approve" verdict is replaced by severity levels.
- The Toolkit review policy does not change. This skill is not a code review.
- Vue equivalents (`<Transition>`, `<TransitionGroup>`, `@after-leave`, `v-if`, `v-html`) are added to the search lists and fixes.
- The persona lines ("I'm ready to ...") and the "Initial Response" sections are removed. Links to skills that are not vendored are removed. Links point to the new reference paths.
- An em-dash in a catalog file name became an en-dash, and the orphaned placeholder row describes the dash in words. No other value changed.
- The prose follows the Toolkit Simple English rules. Code blocks, CSS values, and identifiers stay as upstream wrote them.
