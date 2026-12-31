# Attribution

Vendored from [`emilkowalski/skills`](https://github.com/emilkowalski/skills) at revision `5feb47473c2b4f0b160c7d82f5361e0669e6864f` on 2026-12-10. Current reviewed pin: `3ee2f065beba5b627beba0217d79d17b9c2a8423`, reviewed on 2026-12-31. That revision merges `animate` into `emil-design-eng`, and `review-animations`, `interrupt-ui`, `remove-animations`, `find-animation-opportunities`, and `animation-performance` into `improve-animations`. The Toolkit keeps its file layout and takes over only the fixes: the Expo press recipe that crashed on Reanimated 4, the flick rules for drags, the timer for hold-to-confirm, `visibility: hidden` for closed elements, solid surfaces for reduced transparency, the tap highlight and safe area rules, and three vocabulary terms. The flick limits for one move are 0.5px/ms forward and 0.2px/ms back, not the upstream 0.11px/ms, which reacts to a wobble of the finger. The pin before it was `82d613b20ae1ef6e8c1951232d8f8edabf784f95`. That revision adds `ui-research`, which UI Craft vendors as `references/ui-research.md`, writes the ZWJ emoji in the break-ui catalog as escapes, and removes images and hidden characters. The pin before it was `8660acef2380863cd8a6f40febd208e4f396d0d2`. That revision adds an aiforui.dev link to each skill, adds evals outside the skill directories, and changes the greeting rule of `pick-ui-library` and `review-animations`. The Toolkit removed those greetings and does not copy the links or the evals, so no content changed. The previous pin `17a34418ac3085aa806f09be5669100ad13117a5` removes emphasis words such as "ONE", "REQUIRED", and "Critical", and the subagent count table of `improve-animations`. The Toolkit text already has neither, so no content changed.

The upstream skills are MIT licensed. See `LICENSE` in this directory.

## Merged upstream files

The source names are the paths at the pin `82d613b20ae1ef6e8c1951232d8f8edabf784f95`, before upstream merged the animation skills.

| Toolkit file | Upstream source |
| --- | --- |
| `SKILL.md` | The shared rules of `animate`, `emil-design-eng`, `review-animations/STANDARDS.md`, and `improve-animations/AUDIT.md`: the frequency table, the purpose list, easing, the duration table, properties, interruption, reduced motion, press and hover states, popover origin, and polish |
| `references/animate.md` | `animate/SKILL.md` and `animate/RECIPES.md` |
| `references/choreograph.md` | `choreograph/SKILL.md` and `choreograph/RECIPES.md` |
| `references/gestures.md` | `gestures/SKILL.md` |
| `references/animation-performance.md` | `animation-performance/SKILL.md` and one row of `performance-cheatsheet.md` |
| `references/mobile-native.md` | `mobile-native/SKILL.md` |
| `references/apple-design.md` | `apple-design/SKILL.md` and one row of `ui-cheatsheet.md` |
| `references/emil-design-eng.md` | The parts of `emil-design-eng/SKILL.md` that are not in other files, and rows of `ui-cheatsheet.md` |
| `references/animate-expo.md` | `animate-expo/SKILL.md` and `animate-expo/RECIPES.md` |
| `references/animation-vocabulary.md` | `animation-vocabulary/SKILL.md` |
| `references/libraries.md` | `pick-ui-library/SKILL.md` |

The user-only `ui-audit` skill in this repository contains `break-ui`, `fix-layout-shift`, `interrupt-ui`, `review-animations`, `remove-animations`, and `find-animation-opportunities`.

## Upstream skills not vendored

- `write-swift`: no Toolkit project uses Swift.
- `ask-sonner`: no current Toolkit project uses Sonner. Sonner stays the React pick for toasts in `skills/ui-craft/references/libraries.md`.
- `ask-emil`: the routing table in `SKILL.md` replaces this router. The "UI skills: when to use what" table in the repository `README.md` is adapted from its "Common situations" table.
- `learn-taste`, `prototype`, and `improve-animations`: they conflict with Toolkit rules or roles. They write design rule files, build several unrequested versions, or write plans for other agents. The shared rules and the audit hunt lists of `improve-animations/AUDIT.md` are merged into `SKILL.md` and `ui-audit`.

## Local changes

- `references/ui-research.md` restates upstream `ui-research` in Toolkit words, without the persona line. Screenshots and notes stay in a `mktemp -d` directory and the result is text. No private project data goes to a search. A handoff is a Markdown prompt; the agent does not start another agent.
- `references/visual-details.md` detail 11 (`text-wrap: balance` and `pretty`) is Toolkit text.
- `references/visual-details.md` is Toolkit text, not from `emilkowalski/skills`: nested radii, translucent borders, OKLCH colors and gradients, icon weight, scroll-row edge fades, icon swaps, dark-mode surfaces, full-height areas, and product photos.
- One automatic skill replaces nine upstream skills with separate descriptions. The description is short, and the reference files load only from the routing table.
- Tables and rules that several upstream skills repeat are in `SKILL.md` only: the frequency table, the purpose list, the easing tokens, the duration table, the reduced motion rule, and the "Never Ship" and review checklists of `animate` and `emil-design-eng`.
- `SKILL.md` adds four guard rules. The agent follows project rules during a task and does not edit rule documents, guard tests, or exception lists unless the task is that rule change. It reports each project rule that gives a worse result than these standards, with the reason and the exact rule and guard change. The user decides. A delegated worker reports to the Orchestrator, who asks the user. The rules apply only to the UI that the task changes. The agent does not hand-roll components such as dropdowns, toasts, and drawers, and adds no dependency without user approval. A framework mapping covers Vue 3 with reka-ui, Vue 2.6, and React with Radix.
- `SKILL.md` adds a "Scope" section. It names the accessibility topics that the skill does not cover and the topics that stay with the project.
- The "UI text" section of `SKILL.md` and `references/ui-text.md` are Toolkit additions. They are not from `emilkowalski/skills`.
- The persona lines ("I'm ready to ...") and the "Initial Response" sections are removed.
- Links to skills that are not vendored are removed. Links between skills point to the new reference paths.
- `pick-ui-library` is not a separate command. Guard rule 3 in `SKILL.md` loads `references/libraries.md` when a task needs a component such as a dropdown, toast, or drawer. The reference adds a Vue 3 pick next to each React pick where a maintained one exists, and says "None" where none exists. Vue 2.6 projects add no libraries. The persona line and the install and wire-up step are removed. The agent recommends one library and waits for user approval before it adds it. The `gestures` reference proposes Base UI Drawer only for React projects without a drawer.
- Install commands in `animate-expo` need user approval. The `mobile-native` baseline needs user agreement in an existing app.
- Em-dashes in code comments and table cells became commas, colons, or periods. No code changed.
- The animation vocabulary uses "Term: description" instead of a bold term and an em-dash.
- The prose follows the Toolkit Simple English rules. Code blocks, CSS values, and identifiers stay as upstream wrote them.
