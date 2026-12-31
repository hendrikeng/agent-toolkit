# Gestures

This reference covers drag, swipe, and sheet interactions that follow the finger 1:1 and that the user can interrupt. It applies to drawers, sheets, swipe-to-dismiss toasts and cards, drag-to-reorder, pull-to-refresh, and hold-to-confirm. It also applies when a gesture feels slow, does not follow the finger, jumps on release, or cannot be caught during an animation.

A gesture is direct manipulation. While the finger is down, the UI is the finger. When the finger lifts, physics finishes the motion. Each rule below comes from this split.

## First decision: build it, or use a component?

A correct drawer gesture needs momentum, overlay opacity that follows the drag progress, dismissal that uses velocity, focus trapping, and Escape to close. That is weeks of edge cases. If the project already has a drawer or sheet component (for example Vaul or a reka-ui based component), use it. In a React project without one, Base UI Drawer (`@base-ui/react/drawer`) gives swipe-to-dismiss, snap points, and focus trapping. In a Vue 3 project, the `Drawer` of reka-ui gives the same, with `snapPoints`, `swipeDirection`, and `data-swiping`. Propose the library and wait for approval before you add it. Build the gesture yourself only when no library covers the interaction, for example custom swipe cards.

## The two phases of every gesture

Use this split for each gesture that you build. Most gestures that feel wrong mix the two phases.

```
Is the pointer currently down?
├── Yes → TRACK phase: position maps 1:1 to the pointer.
│         No easing. No duration. No spring. The element IS the finger.
└── No  → RELEASE phase: physics finishes the motion.
          A spring seeded with the release velocity, or a CSS transition
          when the component is CSS-only (Base UI Drawer, hold-to-confirm). Never a keyframe.
```

### Track phase

- 1:1 means 1:1. Drive the position from a `useMotionValue` or from direct `transform` writes. Never use a spring or a transition here. With a spring, the element trails the finger and feels like syrup.
- Write `transform` directly on the dragged element. Never move children through a CSS variable on a parent. CSS variables inherit, so each change recalculates the styles of all descendants. This bug made the drag in Vaul slow past about 20 list items. A direct `transform` on the element fixed it.
- Do not update framework state on each move event. A render on each `pointermove` drops frames. Motion values and direct style writes skip the render cycle. In Vue, do not write a reactive ref on each move event either.
- Rubber-band at the edges. Past a boundary, the element moves only a fraction of the distance (Motion: `dragElastic` of about 0.2). A hard stop feels like a wall. Resistance tells the user that nothing more is there.

### Release phase

- A custom drag finishes with a spring that starts at the velocity of the gesture. The element leaves the finger at the speed that it had. With a fixed-duration ease, each fling lands the same way, and that looks fake.
- Dismiss on distance or velocity. A drag past a distance threshold (about 40 to 50% of the travel) dismisses. A fast flick over a short distance also dismisses. In Motion, read the distance from `info.offset` in `onDragEnd` and track the speed yourself (see "Motion drag properties"). With a distance-only threshold, flicks feel ignored.
- Compare the direction of the flick with the direction of the drag. A quick flick back means cancel, also past the distance threshold.
- Use the speed of the last move. If that move was more than about 50ms before the release, use zero, because a finger that stopped sends no more moves. An average over a longer window hides a quick change of direction.
- A cancelled gesture is not a release. `pointercancel` fires when the browser takes over, usually to scroll. Always return to rest and skip both tests. Motion calls `onDragEnd` for it too, so test `event.type === "pointercancel"`.
- Move a dismissed element past the edge of the viewport. On a wide screen, one card width is not enough, and the element disappears while it is still visible.
- Bounce belongs only at the end of a drag. A drag applies force, like a ball thrown at a wall, so a small bounce on release feels physical. If a button press closes the same element, use zero bounce, because no force was applied. Keep bounce at 0.1 to 0.3. Smaller elements need more bounce to look the same.
- Snap back fast. If the gesture does not pass the threshold, return quickly with the spring. A slow snap-back feels like the UI disagrees with the user.

## Interruptibility

The user must be able to catch a sheet while it closes and drag it back. Springs allow this: a spring keeps its current velocity when it gets a new target. CSS `@keyframes` restart from zero and cannot be caught. For this reason, the early CSS enter animation of Sonner made toasts jump when a second toast arrived. Never use a keyframe animation on anything that a gesture can touch. Use CSS transitions and springs only.

If you track the position yourself, read the current position on the screen at pointer-down (`getComputedStyle(el).transform`). Your state already holds the target, so a start from that value makes the element jump.

## Linked values

The dragged element is rarely alone. An overlay fades, or the page behind it scales. Calculate these values from the drag progress. Do not animate them separately:

```jsx
const y = useMotionValue(0);
const overlayOpacity = useTransform(y, [0, drawerHeight], [1, 0]);
```

With one source of truth, the overlay always fades exactly as far as the drawer is dismissed, also during the gesture and when the user reverses. Two separate animations drift apart as soon as the user interrupts the gesture.

## Motion drag properties

```jsx
const y = useMotionValue(0);
const last = useRef({ t: 0, velocity: 0 });

<motion.div
  drag="y"
  style={{ y }}
  onDragStart={() => { last.current = { t: performance.now(), velocity: 0 }; }}
  onDrag={(e, info) => {
    if (!info.delta.y) return; // Motion can repeat the last move on the next frame
    const now = performance.now();
    last.current = { velocity: (info.delta.y / Math.max(now - last.current.t, 8)) * 1000, t: now };
  }}
  dragConstraints={{ top: 0 }}
  dragElastic={0.2}
  dragMomentum={false}
  onDragEnd={(e, info) => {
    const cancelled = e.type === 'pointercancel'; // the browser took over
    const rested = performance.now() - last.current.t > 50;
    const velocity = cancelled || rested ? 0 : last.current.velocity;
    const flickedBack = velocity < -200;
    if (!cancelled && !flickedBack && (info.offset.y > threshold || velocity > 500)) dismiss();
    else animate(y, 0, { type: 'spring', duration: 0.5, bounce: 0.2, velocity });
  }}
/>
```

Do not use `info.velocity` for the decision. Motion averages it over 100ms, so a quick flick back can still look like a forward move.

`dragMomentum` is on by default. That is correct for a flung card and wrong for a simple move. Turn it off when the element must stop where the finger stops. The example turns it off because `onDragEnd` gives the release to its own spring. `dragConstraints` takes a ref or a bounds object.

## Sheets without springs: the iOS sheet curve

Base UI Drawer has no styles, so you write its motion. To copy the iOS sheet with CSS only, use the curve of Vaul: `cubic-bezier(0.32, 0.72, 0, 1)` over 500ms. The curve is very steep at the start. Thus a 500ms duration still feels fast and lands softly, like a spring. Three rules apply:

- A small floating drawer that does not touch the screen edge uses about 200ms. The 500ms iOS timing looks right only on a full-width sheet attached to an edge:
  ```css
  .DrawerPopup    { transition: transform 0.2s cubic-bezier(0.165, 0.84, 0.44, 1); }
  .DrawerBackdrop { transition: opacity  0.2s cubic-bezier(0.165, 0.84, 0.44, 1); }
  ```
- The component feels like one object. If the drawer opens in 200ms, its height changes and content crossfades use the same timing family. One slow part makes the whole component feel broken.
- No transition while the finger is down. The popup has `data-swiping` during a drag, so turn the transition off there (`.DrawerPopup[data-swiping] { transition: none; }`). Otherwise the drawer trails the finger.

Put `data-base-ui-swipe-ignore` on interactive children, so that a press on a button in the drawer does not start a drag. On a widget that scrolls along one axis, such as a horizontal row of chips, set the attribute to `x`, so that vertical drags still move the drawer. With Vaul, the attribute is `data-vaul-no-drag`.

## Spatial consistency

An element dismisses in the direction from which it entered. The Sonner toast slides up from the bottom, so a swipe down dismisses it. Enter and exit share one axis, and the user finds the gesture without instructions. A gesture along an axis that the element never moved on must be learned.

## Hold gestures are asymmetric

Hold-to-delete and similar press-and-hold interactions use `linear` during the hold. The animation shows time, and time passes linearly. Another curve gives a false picture of the remaining time. If the user releases before completion, snap back fast with `ease-out`. Symmetric timing here is a bug.

Start the action from a timer, not from `transitionend`, and cancel when the finger slides off the button. The hold-to-confirm recipe in [animate.md](animate.md) gives the reasons.

## Touch checklist

Do these checks for each gesture that you ship:

- Test on a real phone. Open the dev server by local IP. Trackpad simulation gives a false picture of touch, and a 60Hz desktop monitor hides rough opacity transitions that a 120Hz phone shows.
- Hit targets are at least 44×44px. Make small visual targets larger with an invisible `::before` hitbox. Do not grow the layout.
- Set `touch-action` on the drag axis (for example `touch-action: pan-x` for a vertical drag), so that native scrolling does not fight the gesture.
- Gate hover effects behind `@media (hover: hover) and (pointer: fine)`. Touch fires false hovers on tap.

## Reduced motion

Tracking is direct manipulation: the user makes the motion, so it stays. Reduce momentum flings, bounce, and decorative motion around the gesture. On release with `prefers-reduced-motion`, settle with a short opacity or position change, not a bouncy spring.

## When it still feels wrong

To fix a spring that feels strange, usually increase `damping`. A gesture that stutters has a performance problem: first check the track phase rules above, then read [animation-performance.md](animation-performance.md). To find the cause of a feeling that you cannot name, record the gesture and step through it frame by frame. For momentum projection, velocity handoff, and rubber-band formulas, read [apple-design.md](apple-design.md).
