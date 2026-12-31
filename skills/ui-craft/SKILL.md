---
name: ui-craft
description: Craft rules for frontend UI. Use when you build, change, or review frontend UI, such as components, styling, layout, interactions, transitions, animations, gestures, mobile web, or React Native and Expo motion. Covers when to animate, timing, interruption, reduced motion, polish, and UI text. Not for backend, API, database, or other non-UI work.
---

# UI Craft

These rules make an interface feel fast and physical. Read this file for each frontend UI task. Then read only the reference files that the routing table names for the task.

## Scope

This skill covers motion, timing, interaction feel, component choice, mobile web behavior, visual polish, and UI text. It covers the access parts of motion and hover: reduced motion and hover on touch screens. It does not cover keyboard and focus order, ARIA, screen readers, color contrast, or forced-colors mode. Use the accessibility rules and tools of the project for those. `/ui-audit a11y` runs them on request.

These topics are out of scope and stay with the project:

- Design token systems, except the easing and duration values here
- Visual regression baselines
- The View Transitions API
- Expo architecture: use the `expo` skill

## Guard rules

1. Follow each project rule, design token, guard test, and exception list during the task. Do not edit project rule documents, guard tests, or exception lists, and do not weaken a guard, unless the task is that rule change. Project rules can be wrong. If a rule gives a worse result than these standards, report it at the end of the task: the rule and its file, what these standards say, why the change is better for the user, and the exact rule change and guard change. The user decides. A delegated worker reports to the Orchestrator, and the Orchestrator asks the user. A rule with a reason that still holds stays, for example `ease-in` exits at 100 to 150 ms with a documented reason.
2. Apply these rules to the UI that the task builds or changes. Do not restyle or add motion to code that the task does not touch. Give other polish ideas as advice in your report.
3. Reuse the UI and animation libraries that the project already has. Do not hand-roll a dropdown, dialog, popover, toast, drawer, command menu, OTP input, chart, virtual list, or drag and drop. Use the component that the project has. If the project has none, read `references/libraries.md`, recommend one library with the reason, and wait for approval from the user before you add it.
4. Upstream examples use React, Motion, and Base UI. For other stacks, use the framework mapping below.
5. If the package has a `storybook` dependency, add or update the story of each shared component that the task adds or changes. A shared component is one that more than one screen uses. Cover the states that the task adds or changes, and follow the stories beside it. Before the first story, run `STORYBOOK_DISABLE_TELEMETRY=1 npx --no-install storybook skills --help` in that package. If the command exists, print the skill for writing stories and follow it for imports, play functions, and mocks. The Toolkit sets which stories to write. Storybook sets how to write them. Project rules take precedence. If the project has no Storybook, do not add it.

## Tailwind CSS

If the project uses Tailwind CSS, first read the installed `tailwindcss` version from the lock file or `node_modules/tailwindcss/package.json`.

- Version 4: keep the theme in CSS as `@theme` variables, for example `--color-brand-500`, and load Tailwind with `@import "tailwindcss"`. Do not create `tailwind.config.js`. If the project has one, it loads through `@config`. Keep it.
- Version 4 renamed utilities: v3 `shadow-sm`, `rounded-sm`, `blur-sm`, and `drop-shadow-sm` are `-xs` in v4, and the bare v3 names are `-sm`. Write `outline-hidden` for v3 `outline-none`, `ring-3` for v3 `ring`, and opacity modifiers such as `bg-black/50` for `bg-opacity-*`.
- Version 4 applies stacked variants from left to right, for example `*:first:pt-0`. Use `var(--color-red-500)`, not `theme()`.
- Version 3: follow the existing setup of the project. Do not upgrade Tailwind unless that is the task.

## Should it animate?

| How often the user sees it | Decision |
| --- | --- |
| 100 or more times a day: keyboard shortcuts, command palette | No animation |
| Tens of times a day: hover, list navigation | Very small and fast motion, or none |
| Occasional: modals, drawers, toasts | Standard animation |
| Rare or first time: onboarding, success | Delight is allowed here |

Never animate a keyboard shortcut, the command palette, a focus jump, or arrow-key navigation. Before you write motion, name its purpose: feedback, spatial consistency, state indication, prevention of a jarring change, explanation (marketing and onboarding only), or delight (rare tier only). If you cannot name a purpose, do not animate. Data that the user reads or acts on does not move for decoration.

## Timing

Use `ease-out` to enter or exit, `ease-in-out` to move on screen, `ease` for hover and color, and `linear` for constant motion and progress. Do not use `ease-in` on UI unless the project decided it with a reason (guard rule 1). The built-in CSS curves are weak. Use the project tokens, or these:

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);        /* strong ease-out for UI */
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);    /* strong ease-in-out for on-screen movement */
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);     /* iOS-like drawer curve (Ionic) */
```

| Element | Duration |
| --- | --- |
| Button press feedback | 100–160ms |
| Tooltips, small popovers | 125–200ms |
| Dropdowns, selects | 150–250ms |
| Modals, drawers | 200–500ms |
| Toasts | 400ms `ease`. 200–250ms for a confirmation that the user sees many times a day, such as "Saved" |
| Marketing / explanatory | Can be longer |

UI animation stays under 300 ms. Modals, drawers, sheets, and toasts are the exceptions. An exit is shorter than its entrance. A deliberate phase is slow and the system response is fast: a hold-to-confirm fill takes 2s `linear`, and the release takes 200ms `ease-out`. For drag, momentum, and gestures that the user can reverse, use a spring: `{ type: "spring", duration: 0.5, bounce: 0.2 }`. Keep bounce at 0.1 to 0.3, and use it only after a gesture with momentum.

## Properties, interruption, and access

- Animate `transform` and `opacity`. `clip-path` is also allowed. Animate `height` only for an accordion. Never use `transition: all`, and always name the property, because `transition: 400ms ease` also means `all`.
- If you write `var(--ease-out)`, make sure that the project defines it. An undefined variable makes the whole `transition` invalid, so nothing animates.
- Never start from `scale(0)`. Start from `scale(0.95)` (0.9 to 0.97) with `opacity: 0`.
- A popover, dropdown, menu, or tooltip scales from its trigger: set `transform-origin` to the origin variable of the library. Radix and reka-ui Select set this variable only with `position="popper"`. A modal stays centered.
- Do not move a child through a CSS variable on its parent, because each descendant then recalculates its styles. Set `transform` on the element.
- Animate from the current on-screen value. For anything that the user can trigger quickly or reverse, use CSS transitions or springs. Keyframes restart from zero, so use them only for spinners, marquees, and one-time entrances.
- Never block, disable, or queue input while an animation runs. The state changes on the click, and the animation only shows the state.
- An element exits along the path of its entrance.
- If a closed element stays mounted, set `visibility: hidden` in the closed state and add `visibility` to the transition. With `opacity: 0` alone, the element still takes clicks and focus. `pointer-events: none` alone leaves it in the tab order.
- Give each pressable element `transform: scale(0.97)` on `:active` with `transition: transform 160ms var(--ease-out)`. Show feedback on pointer-down, not on release.
- Put hover motion inside `@media (hover: hover) and (pointer: fine)`. Touch screens keep a false hover after a tap. The Tailwind 4 `hover:` variant already applies only inside `@media (hover: hover)`, and that meets this rule.
- With `prefers-reduced-motion: reduce`, use fewer and gentler animations, not zero. Keep opacity and color changes. Remove movement. The reduced-motion rule must win, so match the specificity of the start and end states, for example `.popover[data-starting-style]`.
- A group entrance has one entrance per container and a 30 to 80 ms stagger with uneven gaps. Never stagger UI that the user opens many times a day.

## Polish

- Tooltips wait before the first one opens. After that, nearby tooltips open at once with no animation.
- If a crossfade shows two overlapping states, add `filter: blur(2px)` during the transition. Keep blur under 20px.
- Use `font-variant-numeric: tabular-nums` on numbers that change.
- Check the feel at 2 to 5 times the duration, or frame by frame in the DevTools Animations panel. Test gestures on a real phone.

## UI text

Each word on the screen costs attention. Layout, hierarchy, controls, and live data carry the meaning. Before you add text, apply the delete test: without it, does the user lose a fact that the screen does not show? If not, do not add it.

- Do not describe the screen or explain an obvious control: no subtitle that repeats the title, no intro line above data, no "Click Save to apply your changes". Do not fill a `description`, `subtitle`, or `hint` prop only because it exists.
- A label is a noun, a verb, or a verb and a noun: "Projects", "Save", "Add project". An empty state is one short line and one action: "No projects" and a "New project" button.
- Show a status only when it is not normal, or when the status is the data. Do not name the technology behind a feature unless the user chooses it or needs it, for example "Sign in with Google" or "Export as PDF".
- Keep the result of an action that the user cannot undo, limits and formats that the user cannot guess, the reason for a blocked control, errors with a next step, and legal and consent text.
- Keep each accessible name: form labels, `aria-label`, alternative text, and screen-reader text. A placeholder does not replace a label.
- Do not delete text that exists outside the task. Report it. For the full lists, empty states, and translated text, read [references/ui-text.md](references/ui-text.md).

## Framework mapping

| Upstream | Vue 3 with reka-ui | React with Radix |
| --- | --- | --- |
| `AnimatePresence` | `<Transition>`, or `<TransitionGroup>` for lists | Radix `data-state` with CSS, or Motion if the project has it |
| `mode="wait"` | `<Transition mode="out-in">` | `mode="wait"` |
| `mode="popLayout"` | `<TransitionGroup>` with `position: absolute` in the leave-active class | `mode="popLayout"` |
| `[data-starting-style]`, `[data-ending-style]` | `[data-state="open"]`, `[data-state="closed"]` | `[data-state="open"]`, `[data-state="closed"]` |
| `var(--transform-origin)` | `var(--reka-popover-content-transform-origin)`, and the same name for `dropdown-menu`, `select`, `tooltip`, `hover-card`, `combobox`, `context-menu`, `menubar` | `var(--radix-popover-content-transform-origin)`, and the same pattern for other content parts |
| Tooltip `[data-instant]` | `[data-state="instant-open"]` | `[data-state="instant-open"]` |
| `useReducedMotion()` | CSS media query, Tailwind `motion-reduce:`, or `matchMedia('(prefers-reduced-motion: reduce)')` | The same, or Motion `useReducedMotion()` |

Radix and reka-ui keep a closing part mounted only while a CSS `animation` runs, not a transition. Thus exit keyframes on these primitives are acceptable. For an interruptible exit in Vue, use `forceMount` with `<Transition>`. Vue 2.6 projects (wfw, porta-mundi) use `<transition>` with the `v-enter` and `v-leave-to` classes. Vue 3 uses `v-enter-from`.

## Routing

| Task | Read |
| --- | --- |
| Build one web animation, or use a recipe: press, dropdown, tooltip, modal, drawer, toast, accordion, hold-to-confirm, tabs, scroll reveal | [references/animate.md](references/animate.md) |
| Several elements move on one event: stagger, hero entrance, view swap, steps | [references/choreograph.md](references/choreograph.md) |
| Drag, swipe, sheets, snap points, hold gestures | [references/gestures.md](references/gestures.md) |
| Dropped frames, `will-change`, CSS against JavaScript animation | [references/animation-performance.md](references/animation-performance.md) |
| A web app on a phone: hover, taps, viewport height, inputs, safe areas | [references/mobile-native.md](references/mobile-native.md) |
| Spring physics, momentum, translucent materials, typography | [references/apple-design.md](references/apple-design.md) |
| Component polish: clip-path, 3D, springs on the pointer, debugging, review format | [references/emil-design-eng.md](references/emil-design-eng.md) |
| React Native or Expo only | [references/animate-expo.md](references/animate-expo.md) |
| Choose a library for a dropdown, dialog, popover, toast, drawer, command menu, OTP input, chart, virtual list, or drag and drop | [references/libraries.md](references/libraries.md) |
| Find the name of a motion effect | [references/animation-vocabulary.md](references/animation-vocabulary.md) |
| Write or review UI text: labels, subtitles, helper text, empty states, status badges, errors | [references/ui-text.md](references/ui-text.md) |
| Nested radii, borders, OKLCH colors, gradients, icon weight, scroll-row edges, icon swaps, dark-mode surfaces, full-height areas, product photos, line breaks in headings and paragraphs | [references/visual-details.md](references/visual-details.md) |
| The user asks how the best products solve a UI question, or asks for references before building | [references/ui-research.md](references/ui-research.md) |

The user-only `/ui-audit` skill runs a full check of a screen. If the user asks for a UI audit, name it.
