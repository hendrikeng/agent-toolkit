# Apple design for the web

This reference translates the approach of Apple to interface design and fluid, physical motion into web terms. Use it for gesture-driven UI, springs, momentum, interruptible transitions, translucent materials and depth, typography (optical sizing, tracking, leading), reduced motion, and the design principles behind Apple-style interfaces. The source is the WWDC design talks of Apple, mainly *Designing Fluid Interfaces* (WWDC 2018), mapped to CSS, Pointer Events, `requestAnimationFrame`, and spring libraries such as Motion.

The main idea: an interface feels alive when motion starts from the current on-screen value, takes the velocity of the user, projects momentum forward, and the user can grab and reverse it at any moment. Springs do all of this, because they are interruptible and know their velocity.

An interface is fluid when it behaves like the physical world. Things respond at once, move without breaks, carry momentum, resist at boundaries, and change direction during motion. Apple sees design as service to four human needs: safety and predictability, understanding, achievement, and joy.

## 1. Response: remove latency

When lag appears, the feeling of directness "falls off a cliff". Response is the base for everything else.

- Respond on pointer-down, not on release. Highlight a button the moment the user presses it. Feedback that waits for `click` or touch-up feels dead.
- Look for each latency: debounces, artificial timers, transition waits, and the tap delay of about 300ms. Each item on the input path that is not necessary is a regression.
- Feedback continues during the interaction, not only at the end. For a drag, a slider, or a drawer, update the UI 1:1 with the pointer the whole time.

```css
/* Feedback lives on the press, and it's instant */
.button:active {
  transform: scale(0.97);
  transition: transform 100ms ease-out;
}
```

## 2. Direct manipulation: 1:1 tracking

When the user drags something, it stays with the finger and keeps the offset from the point where the user grabbed it. If it snaps its center to the finger, the illusion breaks.

- Use Pointer Events with `setPointerCapture`, so that tracking continues when the pointer leaves the element.
- Keep a short history of positions and times (the last few `pointermove` events), not only the current point. You need the velocity at release.

```js
el.addEventListener('pointerdown', (e) => {
  el.setPointerCapture(e.pointerId);
  const grabOffset = e.clientY - el.getBoundingClientRect().top; // respect where they grabbed
  // ...track position + timestamp history for velocity
});
```

## 3. Interruptibility

This is the most important principle. The user can grab a moving element at any moment and reverse it without a wait. If the user grabs a closing modal again, it follows the finger. It does not first finish closing and then open again.

- Never lock out input during a transition.
- Always animate from the presentation value (the current value on screen), never from the target value. On an interruption, read the live transform of the element and start the new animation there. A start from the logical target causes a visible jump.
- Do not use CSS transitions or `@keyframes` for gesture-driven motion. They cannot be grabbed and reversed smoothly. Springs start from the current value by default, which is what interruption needs.
- When a gesture reverses, blend the velocity. A replacement of one animation with another at the reversal causes a break in velocity, a "brick wall". Spring libraries that keep the velocity through a new target avoid it. iOS does this with additive animations. On the web, choose a spring library that keeps the current velocity.
- Split 2D motion into independent X and Y springs. One spring on a 2D distance goes out of sync when X and Y have different velocities.

## 4. Behavior over animation: use springs

A fixed-duration animation cannot respond to new input. A spring can: new input only changes the target, and the motion continues. Use springs for anything that the user can touch.

Apple replaced the physics values (mass, stiffness, damping) with two parameters for designers:

- Damping ratio controls overshoot. `1.0` is critically damped: no bounce, a smooth settle. Below `1.0`, the value overshoots and oscillates. Lower means more bounce.
- Response is how fast the value reaches the target, in seconds. Lower is faster. It is not a duration. A spring has no fixed duration. Its settle time comes from the parameters.

Defaults:

- Start most UI at damping `1.0` (critically damped).
- Add bounce (damping of about `0.8`) only when the gesture had momentum (a flick, a throw, a drag release). Overshoot on a menu that faded in feels wrong. Overshoot on a card that the user flicked feels right.

Values that Apple ships:

| Interaction | Damping | Response |
| --- | --- | --- |
| Move / reposition (e.g. PiP) | `1.0` | `0.4` |
| Rotation | `0.8` | `0.4` |
| Drawer / sheet | `0.8` | `0.3` |

In Motion, the `bounce` and `duration` spring API maps closely to the damping and response of Apple. A safe house style is `bounce: 0` springs by default. The Motion `damping` value is a physics coefficient, not the damping ratio of Apple. Keep bounce for physical interactions with momentum.

```js
import { animate } from 'motion';

// Critically damped default (no overshoot)
animate(el, { y: 0 }, { type: 'spring', bounce: 0, duration: 0.4 });

// Momentum interaction: a little bounce, only because a flick preceded it
animate(el, { y: target }, { type: 'spring', bounce: 0.2, duration: 0.4 });
```

## 5. Velocity handoff

When a gesture ends, the animation continues at the exact velocity of the finger. Then there is no visible seam between drag and animation. This detail separates "fluid" from "fine".

Give the release velocity of the pointer to the spring as its start velocity. Some spring APIs want a relative velocity. Divide it by the remaining distance to the target:

```
relativeVelocity = gestureVelocity / (targetValue − currentValue)
```

Example: the element is at `y=50` and the target is `y=150` (100px to go). The finger moves at 50px/s, so the start velocity is `50 / 100 = 0.5`. Motion takes an absolute velocity in px/s directly (the `velocity` option), so you usually give it the raw value.

## 6. Momentum projection

Do not snap to the nearest boundary from the release point. Use the velocity to project the resting position, like scroll deceleration. Then snap to the target nearest to that projected point. This makes a flick feel like a throw.

The projection function of Apple (from the sample code of *Designing Fluid Interfaces*):

```js
// decelerationRate ≈ 0.998 for normal scroll feel; 0.99 for snappier
function project(initialVelocity /* px/s */, decelerationRate = 0.998) {
  return (initialVelocity / 1000) * decelerationRate / (1 - decelerationRate);
}

const projectedEndpoint = currentPosition + project(releaseVelocity);
const target = nearestSnapPoint(projectedEndpoint);   // choose target from the projection
animateSpringTo(target, { velocity: releaseVelocity }); // then hand off velocity (§5)
```

The textbook formula `v²/(2·decel)` is not what Apple ships. Use the exponential-decay form above. Good bottom sheets and carousels (Vaul, Embla) behave this way.

## 7. Spatial consistency

- Enter and exit along the same path. A panel that slides in from the right dismisses to the right. In from the right and out at the bottom feels disconnected.
- Anchor interactions to their source. A menu, popover, or sheet starts from the element that opened it. Set `transform-origin` to the trigger, so that the relation between the button and the content is clear.

## 8. Hint in the direction of the gesture

People predict a final state from a path. The frames in between show where things go. Control Center modules "grow up and out toward your finger". Make the frames in between point at the result.

## 9. Rubber-banding

At an edge, resist more and more. Do not stop hard. A hard stop reads as "frozen". Continuous resistance reads as "responsive, but nothing more is here". The damping increases the further the user drags past the boundary.

```js
// The further past the bound, the less the element follows: real things slow before they stop
function rubberband(overshoot, dimension, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}
```

## 10. Gesture details

- Tap: highlight on touch-down (at once), commit on touch-up. Add about 10px of hit padding around the target. Let the user cancel by dragging away, and come back.
- Drag and swipe: require a small movement (about 10px) before you commit to a direction, then track 1:1.
- Detect all possible gestures in parallel from the first move. Cancel the others when the intent is clear. Do not use recognizers that report only a final state (`swipeleft`-type events). They discard the continuous tracking that feedback needs.
- Keep disambiguation delays short. Double-tap detection always delays single taps. Accept that cost only where a double tap exists.

## 11. Smooth frames

Smoothness is about what is in the frames, not only the frame rate.

- For very fast motion, a small motion blur or stretch shows the speed better than a hard, sharp streak.
- `requestAnimationFrame` is the display-synced clock of the web (Apple uses `CADisplayLink`). Animate only `transform` and `opacity`. Add `will-change` only after you measure a shift or dropped frames (see [animation-performance.md](animation-performance.md)).

## 12. Materials and depth

Apple uses translucent materials as a floating layer that gives structure without taking focus. On the web, use `backdrop-filter`.

- Build navigation bars, toolbars, and sheets as translucent layers (`backdrop-filter: blur()` and a semi-transparent background), with content that scrolls under them. Do not use opaque bars that take a fixed strip.
- The weight of a material shows hierarchy. Darker, heavier materials separate structural regions (sidebars). Lighter materials draw attention to interactive elements (buttons). Never put a light translucent surface on another one, because the text becomes unreadable.
- Bigger surfaces look thicker: stronger blur and a deeper shadow than small chips. A shadow can depend on context: heavier over busy or text content, lighter over plain backgrounds.
- Dim to focus, separate to keep flow. A modal task puts a dimming scrim behind the surface and moves the background back. A parallel panel that does not block uses translucency and an offset without a scrim. For stacked sheets, dim and push back each parent layer a bit more.
- Vibrancy keeps text readable over changing backgrounds. On blurred surfaces, do not use flat gray text. Use higher contrast, a slightly heavier weight, and a little more letter spacing. Put color on a solid layer, not on the translucent foreground.
- Use scroll edge effects, not hard dividers. Instead of a 1px border under a sticky header, fade a small blur or gradient mask where content meets floating chrome, only where they overlap.
- Materialize, do not only fade. For glass or blur surfaces, animate the blur radius and the scale together on enter and exit.

```css
.toolbar {
  background: rgba(255, 255, 255, 0.6);
  backdrop-filter: blur(20px) saturate(180%);
  border-top: 1px solid rgba(255, 255, 255, 0.4); /* bright top edge = light catching the material */
}
```

## 13. Motion, sound, and haptics

Three rules from *Designing Audio-Haptic Experiences*:

1. Causality: the cause of the feedback is clear. Start it on the real event (the toggle flips, the item snaps home), and match its character to the physical action.
2. Harmony: the visual, the sound, and the haptic start on the same frame. Latency between them destroys the illusion. A CSS transition must not lag behind the audio or the haptic (Vibration API).
3. Utility: add feedback only where it has value. Keep haptics and sound for important moments (success, error, commit, snap). Too much feedback teaches users to ignore all of it.

## 14. Reduced motion and accessibility

Reduced motion does not mean no feedback. It means a gentler equivalent without vestibular motion. Respond to three independent signals in your components:

- `prefers-reduced-motion: reduce`: replace slides, springs, and parallax with short opacity cross-fades or static transitions. Remove elastic overshoot. Keep opacity and color changes that help understanding.
- `prefers-reduced-transparency: reduce`: make translucent surfaces more solid. Increase the background opacity and remove the blur.
- `prefers-contrast: more`: almost solid backgrounds with a clear, contrasting border.

Also avoid moving backgrounds over the full viewport, slow looping oscillations (near 0.2 Hz, one cycle per 5s), and sudden jumps in brightness (ease the change between dark and light themes). Make large moving objects semi-transparent while they travel. Fade big surfaces out during a large move and back in when they settle.

```css
@media (prefers-reduced-motion: reduce) {
  .sheet { transition: opacity 200ms ease; transform: none !important; }
}
/* After the light and dark rules, so these win. Set both the surface and its
   text, once per theme, or dark mode ends up with light text on white. */
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .toolbar { background: Canvas; color: CanvasText; backdrop-filter: none; }
}
```

`Canvas` and `CanvasText` follow the `color-scheme` of the element. Use them only if the whole app supports light and dark through `color-scheme`. If the app has its own theme class or only a light theme, use its solid surface and text tokens instead. Test both settings at the same time, in light and in dark.

Do not add a dark version to an app that has only a light one. The toolbar would turn dark with the system while its icons and buttons stay dark.

## 15. Typography

Apple designs type that changes shape with size. The same rules apply on the web (from *The Details of UI Typography*, WWDC 2020).

- Tracking (letter spacing) depends on size. Never use one value for all sizes. Large display text needs negative tracking. Small text needs slightly positive tracking. Tighten headings and keep body text near `0`.
- Leading (line height) goes down as size goes up: tight on large headings, looser on body text. Increase it for scripts with tall ascenders and descenders. Tighten it for dense UI.
- Build hierarchy from weight, size, and leading together, not from size alone. Weight adds emphasis without more space.
- Respect the text size setting of the user. Scale the layout with the text: spacing in `rem` or `em`, not fixed px.
- Use the system font of the platform before a custom face. It already has optical sizing, tracking tables, and legibility tuning. Change it only for a reason.
- Limit body text lines to about 65 characters (`max-width: 65ch`).

```css
:root { font: 100%/1.5 system-ui, sans-serif; } /* body: system font, comfortable leading */

.display {
  font-size: clamp(2rem, 5vw, 4rem);
  line-height: 1.05;        /* tight leading for large text */
  letter-spacing: -0.02em;  /* negative tracking as it grows */
  font-optical-sizing: auto;
}
```

## 16. Design principles

The motion and craft above serve the eight design principles of Apple (*Principles of Great Design*, WWDC 2026). Use these names when you reason:

1. Purpose: build with intention, and decide what not to build. Each feature asks for the time, attention, and trust of the user.
2. Agency: keep people in control. Offer choices. Make slips easy to undo. Use a confirmation dialog only for destructive actions that cannot be undone, because too many dialogs teach people to click through.
3. Responsibility: act in the interest of the user. Ask for data at the right moment, only for what you need. Expect misuse and harm, especially with AI. Remove a feature if its risk is larger than its value.
4. Familiarity: build on what people already know. Things that look the same behave the same and stay in the same place. Break a familiar pattern only if you can prove that the new one is better, and test it.
5. Flexibility: design for different contexts, devices, and abilities. Adapt to the platform (phone: quick touch, desktop: deep workflows with a precise pointer).
6. Simplicity, not minimalism: remove what is not necessary so that the core purpose is clear. Use plain language and fewer steps. Use order, spacing, and contrast so that the most important thing is the most obvious. Show the common path first and advanced options one level deeper.
7. Craft: each spacing, timing, and alignment value is a deliberate choice that you can defend. Jittery scroll, misaligned icons, and layouts that break on rotation look careless.
8. Delight: the result of the other seven, not confetti on top. Decide which emotion people feel (calm, confident, excited) and support it in each decision.

Tactical rules for these principles:

- Feedback has four kinds: status, completion, warning, and error. Confirm important actions, show ongoing status, warn before problems, and validate inline (not on submit).
- Wayfinding: each screen answers "Where am I? Where can I go? What is there? How do I get out?" Never trap the user.
- Grouping and mapping: nearness means relation. Put a control near what it changes. If a control needs a label to explain it, the mapping is weak.
- Direct, specific labels are better than safe generic ones. Name navigation items for their content ("Progress", "Library"), not with vague names ("Home").

## 17. Process

- Build interactive prototypes. You find the interface when you build and use it. In the Toolkit, build them only when the user asks.
- Design interaction and visuals together. Motion is not a layer that you add after the pixels.
- Test with real people in real contexts. Review motion with fresh eyes, in slow motion and frame by frame.

## Quick reference

| Need | Technique | Concrete value |
| --- | --- | --- |
| Default UI spring | Critically damped, no overshoot | `damping 1.0`, `response 0.3–0.4` |
| Momentum / flick spring | Under-damped, slight bounce | `damping ~0.8`, `response 0.3–0.4` |
| Gesture → spring velocity | Hand off release velocity | `gestureVelocity / (target − current)` if normalized |
| Flick landing point | Project momentum | `current + (v/1000)·d/(1−d)`, `d ≈ 0.998` |
| Interrupt cleanly | Start from presentation (live) value | read the on-screen transform |
| Avoid reversal "brick wall" | Carry velocity through re-target | spring that blends velocity |
| Decide reverse vs. commit | Snap to the point nearest the projected endpoint | at release |
| 1:1 drag | Pointer Events + capture | respect the grab offset |
| Feedback | On pointer-down, continuous | never only at the end |
| Boundary | Rubber-band, no hard stop | progressive resistance |
| Translucent chrome | `backdrop-filter` layer | content scrolls under |
| Type tracking | Size-specific, never fixed | tighten large text (`-0.02em`), body near `0` |
| Reduced motion | Cross-fade, not slide/spring | `@media (prefers-reduced-motion)` |
