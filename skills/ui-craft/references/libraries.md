# Libraries

This reference is a curated list of libraries for common UI tasks. Use it when the task needs a component that is hard to build well, such as a dropdown, a dialog, a toast, or a drawer, and the project has no such component yet.

## How to use this list

1. Name the task, not the library that the user named. "Show a dropdown" is a primitives task.
2. Read `package.json` and the component folders of the project. If the project already has a component or a library for the task, use it. If the project uses a different library than this list (for example `react-window` instead of Virtuoso), keep it. You can mention the list pick in your report.
3. If the project has nothing for the task, recommend one library from the list for the framework of the project. Give the reason in one sentence. Do not give a menu of options when the list has a clear answer.
4. Wait for approval from the user before you add the library. Do not install it, and do not change `package.json` or the lock file before the user agrees.
5. If the list does not cover the task, say so. Then recommend from your own knowledge, and say that the pick is not from the list.

Vue 2.6 projects (wfw, porta-mundi): use what the project has. Do not add libraries for Vue 2. Most Vue picks below need Vue 3.

The React picks come from the upstream list. A Vue 3 pick is given where a maintained equivalent exists. "None" means that no credible Vue option exists. In that case, use the component that the project has, or ask the user.

## UI components and primitives

| Task | React | Vue 3 | Why |
| --- | --- | --- | --- |
| Unstyled, accessible components: dialogs, popovers, menus, selects, dropdowns | [Base UI](https://base-ui.com) (`@base-ui/react`) | `reka-ui` | Focus trapping, dismissal, keyboard support, and accessibility are done for you |
| Command menus (Cmd+K palettes) | [cmdk](https://cmdk.paco.me) | `reka-ui` `Listbox` or `Combobox` (the shadcn-vue Command component uses them) | Filtering, keyboard navigation, and grouping are done for you. No maintained port of cmdk exists for Vue. |
| Toasts and notifications | [Sonner](https://sonner.emilkowal.ski) | `vue-sonner` | Stacking, swipe to dismiss, and timing are done for you |
| Drawers and bottom sheets | [Base UI Drawer](https://base-ui.com/react/components/drawer) | `reka-ui` `Drawer` (checked in reka-ui 2.11.0) | Swipe to dismiss, snap points, scroll locking, and focus trapping are done for you |
| One-time password and verification code inputs | [input-otp](https://input-otp.rodz.dev) | `reka-ui` `PinInput` | Paste, autofill, and caret handling are done for you |
| Control panels for tweaking values | [Leva](https://github.com/pmndrs/leva) | `tweakpane` (no framework) | A panel of controls with little code |

## Motion and visuals

| Task | React | Vue 3 | Why |
| --- | --- | --- | --- |
| General animation: springs, layout animations, enter and exit | [motion](https://motion.dev) | `motion-v` | Springs, layout animation, exit animation, and gesture values |
| Animated numbers: counters, prices, stats | [NumberFlow](https://number-flow.barvian.me) (`@number-flow/react`) | `@number-flow/vue` | Digit transitions instead of a text swap |
| Animated text | [torph](https://torph.lochie.me/) | `torph` (supports Vue) | Text that morphs between values |
| 3D globes | [Cobe](https://cobe.vercel.app) | `cobe` (no framework) | A small WebGL globe |
| Dynamic Open Graph images (HTML and CSS to SVG) | [Satori](https://github.com/vercel/satori) | `satori` (runs on the server, no framework) | Images from markup without a headless browser |
| Syntax highlighting | [shiki](https://shiki.style) | `shiki` (no framework) | The same grammars and themes as VS Code |

Use motion or motion-v only for springs, layout animations, exit animations, or values that a gesture drives. A hover or a fade does not need a library. Use a CSS transition.

## Charts

| Task | React | Vue 3 | Why |
| --- | --- | --- | --- |
| Real-time and streaming charts | [Liveline](https://github.com/benjitaylor/liveline) | None | A chart that scrolls with time as data points arrive |
| General charts: static charts and interactive dashboards | [recharts](https://recharts.org) | `@unovis/vue` (the shadcn-vue charts use it) | Common chart types as components |

If the data points arrive live and the chart scrolls with time, use Liveline. For all other charts, use recharts.

## Interaction and performance

| Task | React | Vue 3 | Why |
| --- | --- | --- | --- |
| Drag and drop | [dnd kit](https://dndkit.com) (`@dnd-kit/react`) | `@dnd-kit/vue` | Pointer, touch, and keyboard dragging with accessibility |
| Virtualization: long lists, large tables | [Virtuoso](https://virtuoso.dev) (`react-virtuoso`) | `@tanstack/vue-virtual` | Only the visible rows render |

## State and styling

| Task | React | Vue 3 | Why |
| --- | --- | --- | --- |
| Shared state | [zustand](https://zustand.docs.pmnd.rs) | `pinia` | A small store without a provider tree |
| Conditional `className` strings | [clsx](https://github.com/lukeed/clsx) | `clsx` (no framework), or the array and object `class` binding of Vue | Readable class conditions |
| Typed variants for Tailwind classes | [cva](https://cva.style) (`class-variance-authority`) | `class-variance-authority` (no framework) | A typed API for size, intent, and state variants |
| Theme switching and dark mode without a flash on load | [next-themes](https://github.com/pacocoursey/next-themes) | `useColorMode` or `useDark` from `@vueuse/core` | Reads and stores the theme before the first paint |

Use clsx for a few conditional classes. Use cva when a component has real variants (size, intent, state). The two work together.

## Common mistakes to catch

- A toast built by hand or with a modal library: use the toast library.
- A dropdown or dialog made from a `<div>` with manual focus code: use the primitives library. It handles accessibility, focus trapping, and dismissal.
- A number that animates by a text change on each render: use NumberFlow.
- A list of 1,000 or more rows that renders in full: use virtualization before pagination hacks.
- Shared state passed through many levels of props: use the store library.
- Class ternaries three conditions deep in a template literal: use clsx, or cva if the classes are variants.
