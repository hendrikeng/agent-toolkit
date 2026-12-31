# Animation review

This check reviews the animation and motion code of the target against the craft rules in [the UI Craft skill](../../ui-craft/SKILL.md). It looks for motion that feels right, not only motion that runs. A transition that works but feels slow, starts from the wrong origin, fires too often, or drops frames is a finding.

The findings are advice. A project decision with a documented reason that still holds is not a finding, for example a documented `ease-in` exit at 100 to 150 ms. A project rule that blocks good motion, for example a guard that forbids all enter and exit animations, goes to "Rule changes" with the reason. Take each value that you recommend from UI Craft or its references. Do not approximate.

## The ten standards

A violation of one of these is a finding:

1. Justified motion. Each animation has a purpose from the UI Craft list. "It looks cool" on a frequently seen element is a finding.
2. Frequency. Keyboard actions and actions that the user does 100 or more times a day have no animation. Tens of times a day get reduced motion. Occasional actions get standard motion. Rare actions can have delight.
3. Responsive easing. Entering and exiting elements use `ease-out` or a strong custom curve. `ease-in` on UI is a finding. The built-in CSS curves are weak on deliberate motion. A Sonner-style toast with 400ms `ease` is an exception.
4. UI animation stays under 300ms. Modals, drawers, sheets, and toasts are the exceptions.
5. Origin and physics. Popovers, dropdowns, and tooltips scale from their trigger. Nothing starts from `scale(0)`. Modals stay centered.
6. Interruptibility. Motion that the user can trigger quickly or drive with a gesture uses CSS transitions or springs, not keyframes. Exit keyframes on Radix and reka-ui primitives are acceptable, for example `tw-animate-css` with shadcn. These primitives keep a closing part mounted only while a CSS `animation` runs.
7. Cheap properties. `transform` and `opacity` are preferred. `clip-path` and a measured accordion height are the exceptions. Animated `width`, `height`, `margin`, `padding`, `top`, or `left` is a performance finding. So are Motion `x`, `y`, or `scale` before version 14.2 on a busy page.
8. Accessibility. `prefers-reduced-motion` is honored with gentler motion, not zero. Hover motion is gated behind `@media (hover: hover) and (pointer: fine)`.
9. Asymmetric timing. A deliberate action (a press, a hold, a destructive confirm) is slower, and the system response is fast. Symmetric timing on a press-and-release or a hold interaction is a finding.
10. Cohesion. The motion matches the personality of the component and the product. A playful component can bounce more, and a dashboard stays crisp. A crossfade that shows two states where a small blur can join them is a finding.

## Flag these on sight

- `transition: all`, or a transition with no property name, which means `all`
- `scale(0)`, or a pure fade entrance with no start transform (outside the reduced-motion variant)
- `ease-in` on any UI interaction, or a weak built-in curve on a deliberate animation (a Sonner-style toast with `ease` is an exception)
- An animation on a keyboard shortcut, a command palette toggle, or an action of 100 or more times a day
- A UI duration over 300ms with no stated reason
- `transform-origin: center` on a popover, dropdown, or tooltip anchored to a trigger
- Keyframes on an element that the user toggles, drags, dismisses, or moves again before it settles. Name what interrupts it. A new toast is a new element and does not restart the others (exit keyframes on Radix and reka-ui primitives are acceptable)
- Animated layout properties, except a measured accordion height
- Motion `x`, `y`, or `scale` before `motion` 14.2, or layout animations, on motion that runs while the page is busy
- A CSS variable on a parent that drives a child transform
- A closed element that stays mounted at `opacity: 0` without `visibility: hidden`, so it still takes clicks and focus
- Movement without `prefers-reduced-motion` handling
- Hover motion without the hover media query
- Symmetric enter and exit timing on a press-and-release or a hold interaction
- A group that enters all at once where an uneven 30 to 80 ms stagger belongs (one entrance per container, see [the choreography reference](../../ui-craft/references/choreograph.md))

## Where to look

Search the target for these patterns:

- Purpose and frequency: animations on keyboard actions, command palettes with open and close transitions, and decoration on list items or hover states that the user hits constantly.
- Easing and duration: `ease-in` anywhere, plain `ease` or `linear` on entrances, durations over 300ms on UI other than modals, drawers, sheets, and toasts, and a tooltip delay plus animation on each tooltip of a toolbar.
- Physics and origin: `scale(0)`, pure fade entrances, `transform-origin: center` or no origin on elements anchored to a trigger, and pressable elements with no press feedback.
- Interruptibility: `@keyframes` on an element that changes its target before it settles (a toggle, or a toast that is dismissed or moves up for a new one), gesture handlers with fixed-duration keyframes, drags without dismissal by velocity, and hard stops at drag boundaries.
- Performance: `transition: all`, animated layout properties, Motion shorthands on busy pages before version 14.2, layout animations on busy pages, `setProperty('--x', …)` that drives child transforms, and `requestAnimationFrame` loops that CSS can replace.
- Accessibility: movement without `prefers-reduced-motion` handling, ungated `:hover` motion, and reduced-motion code that removes all feedback.
- Cohesion and tokens: easings and durations that are almost the same in several places (propose shared tokens), one bouncy component in a crisp app, group entrances without a stagger, and crossfades that show both states.

## Fix order

When you propose fixes, prefer the earlier steps:

1. Delete the animation (high frequency, no purpose, keyboard action).
2. Reduce it: shorter duration, smaller transform, fewer animated properties.
3. Fix the easing: `ease-out` or a strong custom curve instead of `ease-in`.
4. Fix the origin and the physics: correct `transform-origin`, `scale(0.95)` with opacity instead of `scale(0)`.
5. Make it interruptible: transitions instead of keyframes, or a spring for gesture motion.
6. Move it to cheap properties: `transform` and `opacity` instead of layout properties. Upgrade Motion before 14.2 or use the full `transform` string. Use WAAPI for programmatic CSS.
7. Asymmetric timing: slow the deliberate phase, make the response fast.
8. Polish: blur to join crossfades, a stagger for groups, `@starting-style` for entries, a spring for elements that must feel alive.
9. Accessibility and cohesion: add reduced motion and hover gating, and match the personality of the component.

## Make sure that the fix works

The user can apply the "Fix" column as written, so check these points before you report:

- The fix defines each CSS variable that it uses, or it uses the literal curve.
- A change from `scale(0)` to `scale(0.95)` leaves no invisible element that takes clicks. Put `visibility` in the fix.
- After an animation is deleted, no element stays at `opacity: 0`.

If a problem depends on how the element mounts or what triggers it, state what you assume.

## Report

Each finding is one row in the audit table, with `file:line`, the code before in "What happens", and the code after in "Fix". Use these severities instead of a block or approve verdict:

- High: motion that breaks the feel, such as a slow or `ease-in` entrance, an element that appears from nothing, or motion on a keyboard or high-frequency action.
- Medium: motion that must be removed or reduced, performance problems (layout properties, style recalculation on many elements, dropped-frame risk), keyframes where transitions or springs belong, symmetric timing that must be asymmetric, and missing reduced motion.
- Low: wrong origin on small elements, a mismatched personality, a crossfade that a blur can join, and hover gating.

If you cannot judge the feel from code, say so in "Not verified" and name the check: play it at 2 to 5 times the duration, step through it frame by frame, test gestures on a real device, and look again the next day.
