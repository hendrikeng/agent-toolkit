# Design engineering details

This reference holds the parts of the design engineering philosophy of Emil Kowalski that are not already in [SKILL.md](../SKILL.md) or in another reference. Use it for component polish, review notes on UI code, and checks of feel.

## Philosophy

- Taste is trained, not innate. It is the ability to see what makes an interface better. Study why the best interfaces feel the way they do. Reverse engineer animations and inspect interactions.
- Unseen details compound. Users do not notice most details. When a feature works exactly as a person expects, the person continues without a second thought. That is the goal.
- Beauty is leverage. People choose tools by the whole experience, not only by function. Good defaults and good animations are real differences.

## Review format

When you review UI code in a normal task, give the findings as one table with Before, After, and Why columns, one row per issue:

| Before | After | Why |
| --- | --- | --- |
| `transition: all 300ms` | `transition: transform 200ms var(--ease-out)` | Specify exact properties; avoid `all` |
| `transform: scale(0)` | `transform: scale(0.95); opacity: 0` | Nothing in the real world appears from nothing |
| `ease-in` on dropdown | `ease-out` with custom curve | `ease-in` feels sluggish; `ease-out` gives instant feedback |
| No `:active` state on button | `transform: scale(0.97)` on `:active` | Buttons must feel responsive to press |
| `transform-origin: center` on popover | `transform-origin: var(--transform-origin)` | Popovers scale from their trigger (modals stay centered) |

The Why column says in a few words why the change is right. Follow project rules and do not edit them. Report a project rule that gives a worse result at the end of the task (SKILL.md, guard rule 1).

## Perceived performance

Speed in animation changes how fast the user thinks the app is:

- A spinner that turns faster makes loading feel faster, with the same load time.
- A select animation of 180ms feels more responsive than one of 400ms.
- Instant tooltips after the first one (no delay and no animation) make the whole toolbar feel faster.

Easing increases this effect. `ease-out` at 200ms feels faster than `ease-in` at 200ms, because the user sees movement at once.

## Springs that follow the pointer

A visual change tied directly to the mouse position feels artificial, because it has no motion. Use `useSpring` from Motion to interpolate the value with spring behavior instead of an instant update.

```jsx
import { useSpring, useTransform } from 'motion/react';

// mouseX is a motion value (useMotionValue), updated on pointermove

// Without spring: feels artificial, instant
const rotation = useTransform(mouseX, (x) => x * 0.1);

// With spring: feels natural, has momentum
const springRotation = useSpring(rotation, {
  stiffness: 100,
  damping: 10,
});
```

This works because the animation is decoration with no function. On a functional graph in a banking app, no animation is better. Know when decoration helps and when it hinders.

## Blur and press together

Combine blur with the press scale for a polished button state change:

```css
.button {
  transition: transform 160ms var(--ease-out);
}

.button:active {
  transform: scale(0.97);
}

.button-content {
  transition: filter 200ms ease, opacity 200ms ease;
}

.button-content.transitioning {
  filter: blur(2px);
  opacity: 0.7;
}
```

Without blur, the eye sees two objects during a crossfade: the old state and the new state on top of each other. Blur blends the two states, so the eye sees one smooth change.

## Transforms

- `scale()` also scales the children. When a button scales on press, the font size, the icons, and the content scale with it. This is intended.
- `rotateX()` and `rotateY()` with `transform-style: preserve-3d` make real 3D effects in CSS. Orbits, coin flips, and depth effects need no JavaScript.

```css
.wrapper {
  transform-style: preserve-3d;
}

@keyframes orbit {
  from {
    transform: translate(-50%, -50%) rotateY(0deg) translateZ(72px) rotateY(360deg);
  }
  to {
    transform: translate(-50%, -50%) rotateY(360deg) translateZ(72px) rotateY(0deg);
  }
}
```

- Each element has an anchor point for its transforms. The default is the center. For origin-aware interactions, set it to the position of the trigger.

## clip-path for animation

`clip-path: inset(top right bottom left)` defines a rectangular clip region. Each value cuts into the element from that side.

```css
/* Fully hidden from right */
.hidden {
  clip-path: inset(0 100% 0 0);
}

/* Fully visible */
.visible {
  clip-path: inset(0 0 0 0);
}
```

Uses: hold-to-confirm overlays, tab color transitions, and scroll reveals (recipes in [animate.md](animate.md)), and comparison sliders. For a comparison slider, put two images on top of each other. Clip the top one with `clip-path: inset(0 50% 0 0)` and change the right inset with the drag position. You need no extra DOM elements.

## Lessons from Sonner

These principles come from the toast library Sonner and apply to any component:

1. Developer experience is important. Sonner needs no hooks, no context, and no complex setup: insert `<Toaster />` once and call `toast()` from anywhere. Less friction means more use.
2. Good defaults matter more than options. Most users never customize. The default easing, timing, and visual design must be excellent.
3. A name creates identity. "Sonner" (French for "to ring") feels more elegant than "react-toast".
4. Handle edge cases invisibly. Pause toast timers when the tab is hidden. Fill the gaps between stacked toasts with pseudo-elements, so that the hover state stays. Capture pointer events during a drag. Users never notice these details, and that is correct.
5. Use transitions, not keyframes, for dynamic UI. Toasts arrive fast. Keyframes restart from zero when interrupted. Transitions move to the new target smoothly.
6. Build a good documentation site. Let people try the product before they use it. Interactive examples with code snippets lower the barrier.

Cohesion matters. The Sonner animation is slightly slower than typical UI and uses `ease` instead of `ease-out`, so it feels elegant. The animation style matches the toast design, the page design, and the name. Choose motion values for the personality of the component: a playful component can bounce more, and a professional dashboard stays crisp and fast.

When items enter and exit a list, the opacity change must work with the height animation. This is trial and error. No formula exists. Adjust until it feels right.

## Small fixes

| Problem | Solution |
| --- | --- |
| Old timestamps read "340 days ago" | Switch to an absolute date after a week |
| Large headings look off | Tighter tracking, such as `-0.02em` |
| Body text looks awkward | Limit the line to about 65 characters with `max-width: 65ch` |
| Gradient fade has a visible edge | Use an eased gradient: extra color stops along an ease curve |
| Count reads "1 members" | Pluralize with `Intl.PluralRules` |

## Debugging animations

Play animations at reduced speed to find problems that are invisible at full speed. Increase the duration to 2 to 5 times the normal value for a short time, or slow the playback in the DevTools animation inspector. Look for these points:

- Do the colors change smoothly, or do you see two states on top of each other?
- Does the easing feel right, or does the motion start or stop suddenly?
- Is the `transform-origin` correct, or does the element scale from the wrong point?
- Are the animated properties (opacity, transform, color) in sync?

Step through animations frame by frame in the Animations panel of Chrome DevTools. This shows timing problems between properties that you cannot see at full speed.

For touch interactions (drawers, swipe gestures), test on physical devices. Connect the phone with USB, open the local dev server by IP address, and use the remote DevTools of Safari. The Xcode Simulator is an alternative, but real hardware is better for gestures.

Review your work again the next day. You see imperfections with fresh eyes that you missed during development.
