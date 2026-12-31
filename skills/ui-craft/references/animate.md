# Build an animation

This reference turns a request for motion on the web into an implementation. For React Native and Expo, read [animate-expo.md](animate-expo.md) instead. The frequency gate, the purpose list, the easing tokens, and the duration table are in [SKILL.md](../SKILL.md). Do not repeat them here.

There are two failure modes. The worse one is motion on something that must not animate. Sometimes the correct result of this procedure is no code. The second one is the right motion with the wrong parts, for example `ease-in` on an entrance, `scale(0)`, keyframes on a toast, or a dropdown that is too slow.

Make the decision yourself. Do not give the user a menu of motion options. State the reason in one line and write the code.

## Rules

1. Do the steps in order. Steps 1 and 2 decide if the element animates at all.
2. Take each curve, duration, and spring configuration from the project tokens or from SKILL.md. Do not invent values such as `cubic-bezier(0.4, 0, 0.2, 1)` because they look familiar.
3. If the project has easing tokens or a duration scale, extend them. A second, parallel system is a defect.
4. Reduced motion and hover gating are part of the animation. Do not leave them for later.
5. Use the cheapest tool that works.

## Steps

1. Apply the frequency gate in SKILL.md. If the request fails the gate, say so and offer an instant state change or a static cue instead.
2. Name the purpose from SKILL.md. If you cannot name one, stop.
3. Pick the tool (table below).
4. Pick the properties (SKILL.md and the details below).
5. Pick the easing and duration, or a spring.
6. Plan interruption and exit.
7. Add reduced motion and hover gating.

## Pick the tool

Go down the table. Stop at the first row that fits.

| Need | Tool |
| --- | --- |
| Hover, press, color, a state toggle you control with a class or attribute | CSS transition |
| Entry animation on mount, no JS state | CSS `@starting-style` |
| Predetermined motion that must stay smooth while the page is busy loading | CSS animation (`transform`/`opacity` run on the compositor) |
| Programmatic control with CSS performance, no library | WAAPI (`element.animate()`) |
| Springs, layout animations, exit animations, gesture-driven values | Motion (`motion.dev`) |

On `transform` and `opacity`, CSS animations run on the compositor. Animation that uses `requestAnimationFrame` drops frames while the browser loads, runs scripts, or paints. Use CSS for predetermined motion and JavaScript for dynamic motion that the user can interrupt. In a Vue project, use `<Transition>` and CSS before you think about a library.

If the task needs a component, such as a toast, a drawer, a command menu, or a dropdown, use the component library of the project. A hand-made dropdown usually has no focus management. If the project has no such component, propose a library and wait for approval.

## Property details

- `clip-path` is the fourth allowed property (see the recipes). `height` is allowed only for an accordion, because no transform does the same job.
- `transform-origin` goes at the trigger for popovers, dropdowns, menus, and tooltips. Base UI gives `var(--transform-origin)`. SKILL.md lists the variables of reka-ui and Radix. Modals are not anchored to a trigger, so they stay centered.
- Percentages in `translate()` are relative to the size of the element. Use them instead of fixed pixel values.
- New versions of Motion accelerate the independent transforms `x`, `y`, `scale`, and `rotate` in hardware:

```jsx
<motion.div animate={{ x: 100 }} />                          // motion 14.2+: hardware accelerated
<motion.div animate={{ transform: "translateX(100px)" }} />  // hardware accelerated in every version
```

## Springs

Use a spring for drag with momentum, an element that must feel alive, a gesture that the user can interrupt or reverse, and decorative motion that follows the pointer.

```js
{ type: "spring", duration: 0.5, bounce: 0.2 }        // Apple-style, easier to reason about
{ type: "spring", mass: 1, stiffness: 100, damping: 10 }  // traditional physics, more control
```

Keep bounce at 0.1 to 0.3. Most UI has no bounce. Use bounce for drag-to-dismiss and playful interactions.

## Interruption and exit

- Use transitions, not keyframes, for anything that the user can start twice in a second, such as toasts and toggles. A transition moves on from the current value. Keyframes restart from zero.
- Use springs for gestures, because they keep their velocity through an interruption.
- Exit the way the element entered. A toast that slides in from the bottom leaves through the bottom. This symmetric path makes swipe-to-dismiss feel obvious.
- Use asymmetric timing where the user decides. The deliberate phase is slow (a hold-to-confirm press: 2s linear). The system response is fast (release: 200ms ease-out).

## Reduced motion and pointer gating

```css
@media (prefers-reduced-motion: reduce) {
  .element { animation-name: fade; } /* same timing, opacity only, drop transform-based motion */
}

@keyframes fade { from { opacity: 0; } }

@media (hover: hover) and (pointer: fine) {
  .element:hover { transform: scale(1.05); } /* touch fires false hovers on tap */
}
```

```jsx
const reduce = useReducedMotion();
const closedX = reduce ? 0 : '-100%';
```

## Output

Write the code. Then add a few lines at most:

- The gate result: the frequency tier and the purpose. If you rejected part of the request, say which part and why.
- The parts: tool, properties, curve, and duration or spring configuration, one line each.
- What to check by feel. Some results depend on feel that you cannot judge from code, such as a crossfade, the bounce of a spring, or opacity against height in an entering list. Say so. Tell the user to play it at 2 to 5 times the duration or in the DevTools animation inspector, to step through it frame by frame, to test gestures on a real device, and to look again the next day.

The code is the deliverable. Do not write a long report.

# Recipes

Start from the recipe that matches the request, then adapt it. The curves are the `--ease-out`, `--ease-in-out`, and `--ease-drawer` tokens in SKILL.md. The examples use Base UI attributes. For reka-ui and Radix, use the mapping in SKILL.md.

## Button press

Use this on any pressable element. It tells the user at once that the interface received the press.

```css
.button {
  transition: transform 160ms var(--ease-out);
}

.button:active {
  transform: scale(0.97);
}
```

`scale()` also scales the children. The label and the icons move with the button, so the press looks physical. `:active` is a real press on touch, so this needs no hover gating. Gate any `:hover` style separately.

## Dropdown, popover, menu, select

The panel scales out of its trigger, not out of empty space.

```css
.popover {
  transform-origin: var(--transform-origin); /* Base UI supplies this */
  transition:
    opacity 200ms var(--ease-out),
    transform 200ms var(--ease-out);
}

.popover[data-starting-style],
.popover[data-ending-style] {
  opacity: 0;
  transform: scale(0.95);
}
```

The `transform-origin` is the important part. The panel must look like it came out of the element that the user clicked.

## Tooltip

A tooltip has the same shape as a popover, but it is faster.

```css
.tooltip {
  transform-origin: var(--transform-origin);
  transition:
    transform 125ms var(--ease-out),
    opacity 125ms var(--ease-out);
}

.tooltip[data-starting-style],
.tooltip[data-ending-style] {
  opacity: 0;
  transform: scale(0.97);
}

/* Once one tooltip is open, neighbours open instantly */
.tooltip[data-instant] {
  transition-duration: 0ms;
}
```

The first delay prevents accidental tooltips. After the first tooltip opens, skip the delay and the animation. The whole toolbar then feels faster.

## Modal

The modal is the one popover that stays centered.

```css
.modal {
  transform-origin: center; /* exempt: not anchored to a trigger */
  transition:
    opacity 250ms var(--ease-out),
    transform 250ms var(--ease-out);
}

.modal[data-starting-style],
.modal[data-ending-style] {
  opacity: 0;
  transform: scale(0.96);
}

.backdrop {
  transition: opacity 250ms var(--ease-out);
}
```

Animate the opacity of the backdrop with the modal, so that both read as one surface.

## Drawer or sheet

```css
.drawer {
  transform: translateY(0);
  transition: transform 500ms var(--ease-drawer);
}

.drawer[data-closed] {
  transform: translateY(100%);
}
```

Vaul hides a drawer this way before it animates the drawer in. If the user can drag the drawer, read [gestures.md](gestures.md) and the drag-to-dismiss recipe below.

## Toast

```css
.toast {
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity 400ms ease,
    transform 400ms ease;

  @starting-style {
    opacity: 0;
    transform: translateY(100%);
  }
}
```

- The toast uses `ease`, not `ease-out`, and it is slower than typical UI. Sonner feels elegant partly because its motion matches the personality of the component, not the general UI budget.
- For a toast that the user starts many times a day ("Saved", "Copied"), use 200 to 250ms and a shorter travel.
- If `@starting-style` is not available, use a mount flag:

```jsx
useEffect(() => { setMounted(true); }, []);
// <div data-mounted={mounted}>
```

When toasts stack and the list reflows, the opacity change must work with the height change. No formula exists for that pair. Adjust it until it feels right, then look at it again the next day.

## Accordion or collapse

```css
.content {
  overflow: hidden;
  transition:
    height 200ms var(--ease-out),
    opacity 200ms var(--ease-out);
}
```

Keep it short. This animation causes layout work on each frame, so a long duration is slow and expensive. Measure the content height in JavaScript, or use a headless primitive that gives the height. Do not animate to `auto`.

## Stagger a group entrance

Use this for a list or grid that the user sees occasionally, not for a list that the user scrolls past all day. For group entrances, follow [choreograph.md](choreograph.md): one entrance per container and uneven delays.

```css
.item {
  opacity: 0;
  transform: translateY(8px);
  animation: fadeIn 300ms var(--ease-out) forwards;
}

.item:nth-child(2) { animation-delay: 50ms; }
.item:nth-child(3) { animation-delay: 90ms; }
.item:nth-child(4) { animation-delay: 120ms; }

@keyframes fadeIn {
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
```

A stagger is decoration. It must never block interaction while it plays.

## Hold to confirm

Use this for destructive actions where a plain click is too easy to start by accident.

```css
.overlay {
  clip-path: inset(0 100% 0 0);
  transition: clip-path 200ms var(--ease-out); /* release: snappy */
}

/* Set by the same code that starts and clears the timer */
.button[data-holding] .overlay {
  clip-path: inset(0 0 0 0);
  transition: clip-path 2s linear;             /* press: slow and deliberate */
}

.button[data-holding] {
  transform: scale(0.97);
}
```

`linear` is correct here. The fill shows progress, and progress does not ease.

Start the action from a timer, not from `transitionend`. If the user presses again while the fill still drains, the transition reverses, and the browser shortens a reversed transition. The second hold can then finish early and delete something. Start a 2s timer on press, clear it on release, and start the fill from empty each time:

```js
let timer;

function startHold() {
  clearTimeout(timer);
  // Empty the fill without a transition, so a second press does not continue the old one
  overlay.style.transition = 'none';
  overlay.style.clipPath = 'inset(0 100% 0 0)';
  overlay.getBoundingClientRect(); // apply it now
  overlay.style.transition = '';
  overlay.style.clipPath = '';
  button.dataset.holding = '';
  timer = setTimeout(() => { cancelHold(); onConfirm(); }, 2000);
}

function cancelHold() {
  clearTimeout(timer);
  delete button.dataset.holding;
}
```

`onConfirm()` stands for your action. On `pointerdown`, call `startHold` only if `event.button === 0`, so that a right-click does not start the timer. On `contextmenu`, call only `preventDefault()`. Android sends this event about 500ms into a touch hold, so a cancel there makes the hold impossible. Also call `cancelHold` on `pointerup`, on `pointercancel` (the browser took over, for example to scroll), on `blur`, and when the pointer slides off the button. A mouse sends `pointerleave` for that, so call `cancelHold` there. For touch, compare the position with the button on `pointermove`, because touch does not send `pointerleave` during a press. For the keyboard, start on `keydown` of Space or Enter, ignore `event.repeat`, and cancel on `keyup`. Set `type="button"`, so that Enter does not submit a form.

Keep the label readable on both colors. Clip a second, light copy of the label together with the fill.

## Tab indicator with a color transition

Separate color transitions across a tab list never align well. Use a clip instead. Duplicate the tab list. Style the copy as the active state, with a different background and text color. Clip the copy so that only the active tab shows, and animate the clip when the tab changes:

```css
.tabs-active-copy {
  clip-path: inset(0 60% 0 20%); /* driven by the active tab's position */
  transition: clip-path 250ms var(--ease-in-out);
}
```

The text and the background change together, because one element is revealed. Two colors are not interpolated.

## Scroll reveal

Use this only on marketing pages. Do not use it on functional UI that a user visits daily.

```css
.reveal {
  clip-path: inset(0 0 100% 0);
  transition: clip-path 600ms var(--ease-in-out);
}

.reveal[data-visible] {
  clip-path: inset(0 0 0 0);
}
```

Start it with `IntersectionObserver`, or with Motion `useInView` and `{ once: true, margin: "-100px" }`. Play it once. An interface that animates again on each scroll fights its reader.

## Drag to dismiss

Use springs, not durations, because the user can reverse the motion.

```js
// On pointerdown
last = { y, t: performance.now(), velocity: 0 };

// On every pointermove: how fast is this move, in px/ms?
if (y === last.y) return; // a sideways move does not end the flick
const now = performance.now();
last = { y, t: now, velocity: (y - last.y) / Math.max(now - last.t, 8) };
```

```js
// On release: dismiss on a flick, not just on distance. A finger that rested
// before lifting has no speed.
const velocity = performance.now() - last.t < 50 ? last.velocity : 0;
const dir = 1; // the way out: 1 is down, -1 is up
const flickedBack = dir * velocity < -0.2;
const flicked = dir * swipeAmount > 0 && dir * velocity > 0.5;

if (!flickedBack && (flicked || dir * swipeAmount >= SWIPE_THRESHOLD)) {
  dismiss();
}
```

A flick back cancels, also past the distance threshold. The limits are the same as in [gestures.md](gestures.md): 500px/s forward and 200px/s back. A lower limit reacts to a small wobble of the finger. This recipe handles one element. For snap points and sheets, read [gestures.md](gestures.md).

```js
// Set transform on the dragged element directly.
// Driving it through a CSS variable on the parent recalcs styles for every child.
element.style.transform = `translateY(${distance}px)`;
```

Five details separate a good drag from a bad one:

- Capture the pointer when the drag starts, so that the drag continues when the pointer leaves the element.
- Protect against multi-touch. Ignore new touch points with `if (isDragging) return`. Otherwise the element jumps when the user changes fingers.
- Damp the motion past a boundary. The further the user drags past a natural edge, the less the element moves.
- Use friction, not a wall. Allow the over-drag with more and more resistance.
- Return on a cancelled drag. `pointercancel` means that the browser took over, usually to scroll. Skip the distance and velocity tests.

Settle with a spring, so that an interrupted drag keeps its velocity:

```js
{ type: "spring", duration: 0.5, bounce: 0.2 }
```

## Mask a crossfade that does not settle

Sometimes two states overlap visibly during a transition, and no easing or duration fixes it. Then blur the seam:

```css
.content {
  transition:
    filter 200ms ease,
    opacity 200ms ease;
}

.content.transitioning {
  filter: blur(2px);
  opacity: 0.7;
}
```

Without blur, the eye sees two objects that swap. Blur blends them into one change. Keep it under 20px. Heavy blur is expensive, especially in Safari.

## Programmatic, without a library

If the motion needs JavaScript control but no dependency, WAAPI gives CSS performance:

```js
element.animate(
  [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }],
  { duration: 1000, fill: 'forwards', easing: 'cubic-bezier(0.77, 0, 0.175, 1)' }
);
```

It is hardware accelerated, it can be interrupted, and it adds no bundle cost.
