# Animation performance

This reference keeps web animations inside the frame budget. Use it when an animation drops frames, when you choose which property to animate, when you choose between CSS and JavaScript for performance, or before you add `will-change`. The question here is not "does it look right?" but "does each frame finish in time?". For React Native threads, read [animate-expo.md](animate-expo.md).

Performance lets good motion register at all. Sonner at 30fps, with the same easing and durations, does not feel good.

There are two failure modes. The worse one is "it is smooth on my machine". A fast laptop hides almost every problem in this reference. The bar is a mid-range phone, and on a 120Hz screen the budget is half. The second one is `will-change` everywhere. It is the last step, not the first. Most jank comes from the wrong property or a busy main thread, and `will-change` fixes neither.

## Rules

1. Use `transform` and `opacity` by default. Anything else needs a reason. If a cheaper property gives the same visual, use it.
2. Name the cause before you change code. Each fix names the cause from this reference that it removes. "Added `will-change`, seems smoother" is not a diagnosis.
3. Never conclude "it is fine" from a fast machine. Say which findings you verified from code and which need a recording on a real device.
4. Never use `transition: all`. It animates whatever changes next, also layout properties that nobody wanted to animate.
5. Do not trade correctness for a best-effort optimization. The browser decides about hardware acceleration. You decide which properties you animate. Spend effort on the second.

## Symptom table

Start here. Match what the user sees, then read the section for it.

| Problem | Solution |
| --- | --- |
| Animation stutters | Animate `transform`/`opacity`, not `width`/`height`/`top`/`margin` |
| Shadow animation is choppy | `filter: drop-shadow()` (composited in Chrome; measure elsewhere) |
| Jank only during navigation or loading | Move the animation to CSS or WAAPI so it runs off the main thread |
| Motion `x`/`y` drops frames | Upgrade to `motion` 14.2+, or animate the full `transform` string |
| Hand-rolled animation drops frames in React | Write to `ref.current.style`, not state |
| Drag gets laggier as the list grows | Stop animating an inherited CSS variable; set `transform` directly |
| Blur transition lags (especially Safari) | Keep animated `blur()` under 20px |
| Unexpected properties animate | Replace `transition: all` with explicit properties |
| Element shifts 1px when motion starts or ends | `will-change: transform`, only once you see it |
| Long list scrolls slowly | Virtualize: render only what is visible |

## The frame budget

60fps is what the brain reads as fluid motion, and most screens refresh at that rate. It gives the browser 16.7ms (1000/60) per frame. On a 120Hz screen, which most phones and many laptops have, it is 8ms. Design for the smaller number. A layout recalculation on a complex page can take over 100ms. That is not one missed frame, but a dozen.

Two things decide if you stay inside the budget:

1. What you animate: how much work each frame costs.
2. Where it runs: if other work on the page can block it.

## What you animate

To show a visual change, the browser runs up to three steps. Layout calculates the size and position of each element. Paint draws the page into layers. Composite puts those layers on screen. Each property enters this pipeline at one of three points, and the cost differs by an order of magnitude:

| Tier | Properties | Cost |
| --- | --- | --- |
| Composite only | `transform`, `opacity` | Cheapest. Browsers promote these to their own layer. |
| Paint + composite | `box-shadow`, `border-radius`, `color` | No re-measuring, but a redraw every frame. |
| Layout + paint + composite | `width`, `height`, `padding`, `margin`, `top`, `left`, `border-width` | Most expensive. One growing element can move everything around it. |

`transform` and `opacity` change how an element looks, not its place in the document flow. Thus nothing needs a new measurement.

Move down a tier:

| Instead of | Animate |
| --- | --- |
| `width` / `height` / `padding` to grow or shrink | `scale()` |
| `top` / `left` / `margin` to move | `translate()` (percentages are relative to the element's own size) |
| `display` / `visibility` swaps | `opacity`, then `visibility: hidden` once it ends so it stops taking clicks |
| `box-shadow` | `filter: drop-shadow(…)` (Chrome composites `filter`; other engines can repaint, so measure) |

People often miss the last row. An animated shadow looks harmless, but it repaints the element on each frame.

Two more facts:

- Layout animations do not always drop frames. An absolutely positioned element, or one with few children, can animate `padding` without visible cost. But if `scale()` gives the look you want, only `scale()` cannot regress on a slower device. Pick it.
- Layout properties also move the wrong things. An animated `margin-left` on a sidebar pushes the content beside it on each frame. `translateX` does not. For a dashboard next to an opening sidebar, the whole page gets a new layout 60 times a second.

## Where it runs

JavaScript always runs on the main thread. An animation driven by `requestAnimationFrame` competes with all other work of the browser. When the main thread is busy, the code of the animation cannot run and the frame is late.

| Driver | Thread |
| --- | --- |
| JS + `requestAnimationFrame` (GSAP, Motion layout animations) | Main thread, always |
| Web Animations API (`element.animate()`, Motion's `animate()` and `motion/react` components) | Can be hardware-accelerated |
| CSS transitions and keyframes | Can be hardware-accelerated |

Hardware acceleration means that the animation runs off the main thread. It stays smooth while JavaScript works. "JavaScript" and "main thread" are not the same: a JavaScript library that uses WAAPI can be accelerated, but a `requestAnimationFrame` loop cannot. Vue `<Transition>` with CSS classes uses CSS transitions, so it can be accelerated.

`transform` and `opacity` are reliably accelerated. `filter`, `clip-path`, and `background-color` get more support over time.

Watch for motion that runs while the page does heavy work: page transitions, tab indicators during navigation, and anything that runs during data fetching or hydration. The Vercel dashboard animated its active tab indicator with a Framer Motion shared layout animation. The browser loaded the next page at the same moment, so the animation dropped frames. A CSS animation fixed it.

Motion gives `opacity`, `transform`, `clip-path`, and `filter` to WAAPI, so they can be accelerated. The `x`, `y`, `scale`, and `rotate` shorthands depend on the version:

```jsx
<motion.div animate={{ x: 100 }} />                          // motion 14.2+: hardware-accelerated. Before: main thread, can jank
<motion.div animate={{ transform: "translateX(100px)" }} />  // hardware-accelerated in every version
```

From `motion` 14.2, Motion combines the shorthands on an HTML element into one accelerated `transform` animation, so keep them. On older versions, use the string form when the animation must survive a busy main thread. In every version, these stay on the main thread: layout animations (`layout`, `layoutId`), `onUpdate`, `transformTemplate`, inertia, and values that a motion value drives on each frame (drag, `useTransform`).

Acceleration is progressive enhancement. Browsers decline it without notice under conditions that change between versions. For example, Chrome did not accelerate percentage-based transforms for a long time. That is no reason to stop using `translateY(100%)`. Percentages are correct for elements of unknown size (Sonner and Vaul position toasts and drawers that way), and correctness wins over a best-effort optimization.

## Do not animate through framework state

Animation libraries animate outside the render cycle, so they are fine. The trap is a hand-made animation that sets state on each frame. The component then renders every 16.7ms, and the render alone uses the whole budget.

```jsx
// Drops frames: one re-render per frame
setY(nextY);

// Smooth: no re-render
ref.current.style.transform = `translateY(${nextY}px)`;
// or with a motion value: y.set(nextY)
```

Look for state updates in `requestAnimationFrame`, `pointermove`, `scroll`, or drag handlers. In Vue, the same applies to reactive refs that a template reads.

## Two traps that look correct

Both use `transform` and still drop frames.

Inherited CSS variables: the drag in Vaul became slow when a drawer held more than about 20 items, with no renders involved. The drag distance went into a CSS variable that `translateY()` read:

```js
// Recalculates styles for every descendant, every frame
const style = { "--swipe-amount": `${draggedDistance}px` };

// Only touches this element
const style = { transform: `translateY(${draggedDistance}px)` };
```

CSS variables inherit, so a change on a parent recalculates the styles of each child. The more content, the slower each frame. If a `transform` animation becomes worse as content grows, suspect this.

Blur: `filter: blur()` becomes expensive fast, especially in Safari. Keep animated blur under 20px. 2 to 5px is enough to soften a crossfade.

## `will-change`

A browser can move an animation from the CPU to the GPU during the animation, and that handoff can shift the element by a pixel at the start or end. `will-change` promotes the element in advance, so no handoff occurs:

```css
.drawer {
  will-change: transform;
}
```

Add it only after you see the shift or measure dropped frames. Browsers already promote elements that animate `transform` or `opacity`, so on the common path it does nothing, and each promoted layer costs GPU memory. Put it on the element that animates, never on `*` or on large containers. It helps with an expensive paint, such as a large blurred or filtered element. Promote it and keep the layer small.

## Avoid JavaScript animation?

No. Animation on the main thread suffers only when the page is busy at the same time. That is rare, and you can now find it. Motion gives things that CSS cannot: real springs, shared layout animations, exit animations for unmounted components, and momentum gestures. The question is if you need those. The working split: CSS for simple motion and for anything that plays while the page is busy, and Motion for complex, interruptible, gesture-driven motion.

## Workflow

### Phase 1: Find what animates

List each animation in scope with its driver and properties:

| Element | Driver | Properties | Plays during |
| --- | --- | --- | --- |
| Tab indicator | `motion/react` `layoutId` | layout | route change |
| Drawer | CSS transition | `transform` | user drag |
| Card hover | CSS transition | `all` | hover |

Expand `transition: all` and Motion shorthands into what they really animate.

### Phase 2: Diagnose

Go down this list. The most frequent causes come first:

1. Which properties animate? Anything other than `transform` and `opacity` is the first suspect. Look at layout properties first, then `box-shadow` and `border-radius`, which do not look like layout and are easy to miss.
2. Does the jank occur while the page is busy? Navigation, fetching, hydration, a long task. Move the animation to CSS or WAAPI.
3. Does the framework render on each frame? Look for state updates in `requestAnimationFrame`, pointer, or scroll handlers.
4. Does it become worse as content grows? Look for an inherited CSS variable, or too many nodes that animate at the same time.
5. Is a CSS variable animated at all? Does the code use Motion `x`, `y`, or `scale` on a version before 14.2?
6. Is any animated `blur()` above 20px?
7. Does it still shift or stutter? Only now, add `will-change: transform` to the element that animates.

Measure with a recording, not by feel: the DevTools Performance panel for dropped frames and long tasks, and the Animations panel to slow motion down. Profile on a real mid-range phone with remote debugging. CPU throttling on a desktop models a slow CPU, not a weak GPU or a small memory budget.

### Phase 3: Report

For each finding:

```
**[Element]**: `file.tsx:42`
Cause: [which of the causes above]
Before: `transition: all 200ms` (animates `padding`, triggers layout)
After: `transition: transform 200ms` with `scale(0.97)`
Verified: from code / needs a device recording
```

Order the findings by cost: layout before paint, busy main thread before idle. Then stop. Apply fixes when the user asks.
