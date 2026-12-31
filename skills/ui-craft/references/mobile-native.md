# Feel native on mobile web

This reference removes the signs that a web app is "a website in a browser" on a phone. It covers sticky hover states, tap highlight flashes, the `100vh` bug, inputs that zoom the page, slow taps, pull-to-refresh that takes over scroll, content under the notch, long-press text selection on buttons, carousels that scroll the wrong way, and status bar colors. Use it when you build or review a web app for mobile, a PWA, a bottom sheet, a carousel, a full-screen layout, or a touch interaction. For motion, read [animate.md](animate.md). For React Native, read [animate-expo.md](animate-expo.md).

These rules are about the platform layer: viewport, touch, scroll, safe areas, and the browser chrome. A few lines decide if the app feels installed or embedded. Most reports of "the app feels janky on mobile" are not animation problems. They are a 300ms tap delay, a gray flash on tap, or a hover state that stays.

The phone of the user is the source of truth. If you cannot run the app on hardware, say which fixes you verified from code and which need a real device.

There are two failure modes. The worse one is to fix only what the desktop shows. These bugs do not occur in the device emulation of Chrome, so a test there ships all of them. The second one is JavaScript where CSS or a meta tag does the job. Almost every item here is one declaration. A `useIsTouchDevice()` hook to hide hover states is the wrong tool. A media query is the right one.

## Rules

1. Each fix has a reason. Apply a rule where its reason applies, not everywhere by habit. `user-select: none` on body text is a defect. On a button it is correct. If the task is one component, fix that component. A rule on `html` changes each other screen too.
2. Use media queries, not device sniffing. `(hover: hover)`, `(pointer: fine)`, `env()`, and `dvh` tell you what the platform can do. Never branch on user agent strings or screen width to guess touch.
3. Touch and mouse are not exclusive. iPads have trackpads, laptops have touchscreens, and phones can have a mouse. Write for both at once. Gate by capability, not by device.
4. Never disable zoom. `user-scalable=no` and `maximum-scale=1` are accessibility failures. Fix the input font size instead, which caused the zoom.
5. Test on hardware before you call it done. Connect the phone, open the dev server by IP, and use Safari Web Inspector or Chrome remote debugging. Emulation cannot show sticky hover, tap delay, rubber-banding, safe areas, or the keyboard.

## Symptom table

Start here. Match what the user sees, then read the section for the reason and the code.

| Problem | Solution |
| --- | --- |
| Hover state stuck after tap | Wrap in `@media (hover: hover) and (pointer: fine)` |
| Gray/blue flash on tap | Kill `-webkit-tap-highlight-color` |
| Layout has wrong height | `100dvh` (app) or `100svh` (hero) |
| Page zooms into input | Input font size 16px at the minimum |
| Tap feels laggy | Feedback on pointer-down + `touch-action: manipulation` |
| Pull-to-refresh hijacks scroll | `overscroll-behavior: none` on `html, body` |
| Content stops at the notch | `viewport-fit=cover` + `env(safe-area-inset-*)` |
| Long-press selects button text | Add `user-select: none` |
| Carousel scrolls vertically | `touch-action: pan-y` on the gesture surface |
| Status bar color does not match | `theme-color` per color scheme |
| Right in Chrome, wrong on phone | Test on real hardware |

## 1. Hover state stuck after tap

Touch has no hover, so browsers simulate one. The first tap on an element applies `:hover` and keeps it until the user taps somewhere else. A button that scales up on hover stays large after a tap. Put each hover style behind a capability query:

```css
@media (hover: hover) and (pointer: fine) {
  .button:hover {
    background: var(--gray-3);
    transform: scale(1.02);
  }
}
```

Both conditions matter. `(hover: hover)` means that the primary input can hover. `(pointer: fine)` means that it is precise, like a mouse. It excludes touchscreens that claim hover with a coarse pointer (some Android devices). In Tailwind v4, the `hover:` variant already compiles to `@media (hover: hover)`. In v3, set `future.hoverOnlyWhenSupported`.

Touch users still need press feedback. Give it through `:active` (see section 5), which works with each input type.

## 2. Gray or blue flash on tap

iOS Safari and Android Chrome paint a translucent highlight over each tapped element that has a click handler. It is the loudest "this is a website" signal, and it fights your press feedback.

```css
.card {
  -webkit-tap-highlight-color: transparent;
}
.card:active {
  background: var(--gray-4);
}
```

The two rules belong together. The flash is the only feedback that the browser gives, so remove it only from an element that has its own `:active` state. The property is inherited, so on `html` it removes the flash from each link and button in the app. That is correct for a new app where each control has a pressed state. It is a side effect when you fix one card.

## 3. Layout has the wrong height

On mobile, `100vh` is the largest viewport: the height with the browser chrome collapsed. On page load the URL bar is visible, so a `100vh` element overflows by the height of that bar, and a button at the bottom sits under it. Use the dynamic and small units:

```css
/* App shell, drawers, anything that should track the visible area as chrome shows/hides */
.app { height: 100dvh; }

/* Heroes and first screens: the smallest the viewport gets, so nothing is ever cut off */
.hero { min-height: 100svh; }
```

`dvh` changes size as the URL bar collapses. That is correct for an app shell, but it causes layout shifts on marketing content during scroll. `svh` is stable and never overflows, which is correct for a hero. `lvh` is the old `vh`, and you almost never want it. Keep a `100vh` fallback line above only if the support matrix of the project needs it.

## 4. Page zooms into the input

iOS Safari zooms the page when focus goes to an input with a font size under 16px, and it does not zoom out on blur. The user then sees a cropped, moved layout. People use `maximum-scale=1` against this, which is the wrong fix (rule 4).

```css
input, textarea, select {
  font-size: 16px; /* the minimum; 1rem at the default root size */
}
```

If the design needs smaller input text on desktop, make it larger only where it matters:

```css
@media (pointer: coarse) {
  input, textarea, select { font-size: 16px; }
}
```

Also set the keyboard: `inputmode="numeric"` for codes, `inputmode="decimal"` for amounts, `type="email"` and `type="tel"` for their fields, `autocapitalize="none"` and `autocorrect="off"` on usernames and codes, and `enterkeyhint="send"`, `"search"`, or `"done"` so that the return key says what it does.

## 5. Tap feels slow

Two causes add up here.

The 300ms click delay: after a tap, browsers wait to see if a second tap comes, because a double tap zooms. Modern browsers skip the wait when the viewport is `width=device-width`, but not in each case (iOS Safari still waits on some elements). `touch-action: manipulation` tells the browser that this element never zooms on double tap, so it fires `click` at once:

```css
button, a, [role="button"], .tappable {
  touch-action: manipulation;
}
```

Feedback on release instead of press: native buttons respond when the finger lands. A web button that changes only on `click` responds when the finger leaves, and that reads as lag even at 0ms. Style `:active`. If you need JavaScript, listen to `pointerdown`, not `click`:

```css
.button {
  transition: transform 100ms var(--ease-out), background 100ms;
}
.button:active {
  transform: scale(0.97);
  background: var(--gray-4);
}
```

Keep press feedback at 100 to 160ms with `ease-out`. Use the project tokens if they exist. Do not add a new curve.

## 6. Pull-to-refresh takes over scroll

Scroll past the top of the page starts pull-to-refresh on Android Chrome and the whole-page rubber band on iOS. That is fine on a document. It is wrong in an app with its own scroll containers, a drawer that the user drags down, or a canvas. Turn it off only to solve that problem, because people use pull-to-refresh.

```css
html, body {
  overscroll-behavior: none;
}
```

Then, on each inner scroll container (the content of a sheet, a chat list, a sidebar), stop the scroll from chaining to the page at the end:

```css
.sheet-content {
  overflow-y: auto;
  overscroll-behavior: contain;
}
```

`contain` keeps the bounce of the container (which feels native) but stops the page behind it. Use `none` on the root and `contain` on children. Never use a `touchmove` listener with `preventDefault()` for this. It blocks scrolling fully and makes the listener non-passive, which costs frames.

## 7. Content stops at the notch

By default, the browser keeps the page inside the safe area and leaves the notch, the Dynamic Island, and the home indicator zone in the body background color. A native app paints from edge to edge and pads its content away from those zones. Two steps:

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
```

```css
.app-header {
  padding-top: env(safe-area-inset-top);
}
.bottom-bar {
  padding-bottom: env(safe-area-inset-bottom);
}
.sheet {
  padding-bottom: calc(1rem + env(safe-area-inset-bottom));
}
```

`viewport-fit=cover` puts the page under the notch, and `env(safe-area-inset-*)` gives the insets to pad back. Without the meta tag, all `env()` values are `0px`. The inset adds to the height of the element, so do not count it twice. Put the height of the bar on the row inside it, or use `box-sizing: border-box` with `height: calc(56px + env(safe-area-inset-bottom, 0px))`. Reserve the same total at the end of the page. Fixed headers, bottom tab bars, toasts, and sheets need this. Normal page content usually gets it through the padding of the header. Give `env()` a fallback (`env(safe-area-inset-bottom, 0px)`) when you use the value in a `calc`.

## 8. Long-press selects button text

If the user holds a finger on a web button, iOS selects its label or shows the copy and share callout on a link. Native controls never do that. Text that is a control must not be selectable. Text that is content must stay selectable.

```css
button, [role="button"], .tab, .chip, .drag-handle {
  user-select: none;
  -webkit-user-select: none;   /* Safari still needs the prefix */
  -webkit-touch-callout: none; /* no long-press callout on links/images used as controls */
}
```

Never put `user-select: none` on `body`. Users copy addresses, error messages, and order numbers. That is content.

## 9. Carousel scrolls vertically

For the browser, a horizontal swipe on a carousel is ambiguous. It does not know if the user scrolls the page or the track, so it guesses. Often the page jitters up while the carousel moves. Tell it which axes the element owns:

```css
.carousel {
  touch-action: pan-y; /* the carousel handles horizontal; the browser keeps vertical */
}
.drag-surface {
  touch-action: none;  /* a custom gesture (a drag-to-dismiss sheet, a slider) owns every axis */
}
.vertical-sheet-handle {
  touch-action: pan-x; /* the sheet handles vertical drags; horizontal stays with the browser */
}
```

The values name what the browser can still do. `pan-y` on a horizontal carousel means that the browser keeps vertical panning and your code handles horizontal. `none` means that the element handles everything. Use it only on elements that really do, or the user cannot scroll past them.

If the carousel uses native scroll and not a JavaScript gesture, use `scroll-snap-type: x mandatory` on the track and `scroll-snap-align: start` on the slides. The physics of the browser is better than a hand-made spring, and you do not need `touch-action`.

## 10. Status bar color does not match

The status bar and the browser chrome take their color from `theme-color`. With one value, light mode gets a dark bar or dark mode gets a white one. Give each scheme its own:

```html
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff" />
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0a0a0a" />
<meta name="color-scheme" content="light dark" />
```

Match the value to the color at the top of the page: the header background, not the brand color. In Next.js, set it through the `viewport` export (`themeColor: [{ media, color }]`). If the app switches the theme with a class and not with the OS setting, update the tag from JavaScript on toggle. For an installed PWA, set `theme_color` and `background_color` in the manifest to the same colors. `apple-mobile-web-app-status-bar-style` selects `default`, `black`, or `black-translucent`.

## 11. Right in Chrome, wrong on the phone

Nothing above occurs in device emulation. Sticky hover, the tap highlight, the effect of the URL bar on `vh`, input zoom, the click delay, overscroll, safe areas, and the software keyboard are behaviors of real hardware.

- Connect the phone over USB, run the dev server on `0.0.0.0`, and open it by the LAN IP of the machine. Use only a local or test environment with demo data.
- iOS: Safari, then Develop, then the device. Android: `chrome://inspect`.
- Test on a phone that is a few years old, not the newest one. Test with the keyboard open. Test in landscape once.
- If an installed PWA is a target, test it as one. Standalone mode changes the viewport, safe areas, and status bar behavior.

The Xcode Simulator is better than emulation but still misses the feel of touch. Real hardware is the bar.

## Baseline

For a new app for mobile, this is the minimum. Add it before the first component, and only with the agreement of the user if the app already exists:

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff" />
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0a0a0a" />
```

```css
html {
  -webkit-tap-highlight-color: transparent;
  -webkit-text-size-adjust: 100%; /* no font inflation in landscape */
  overscroll-behavior: none;
}

input, textarea, select {
  font-size: 16px;
}

button, a, [role="button"] {
  touch-action: manipulation;
}

button, [role="button"] {
  user-select: none;
  -webkit-user-select: none;
}

@media (hover: hover) and (pointer: fine) {
  /* all :hover rules live here */
}
```

`interactive-widget=resizes-content` makes the software keyboard shrink the layout viewport on Android Chrome, so `100dvh` and inputs at the bottom react to it. If the app is a scrolling document where pull-to-refresh is welcome, remove `overscroll-behavior: none` from `html`.

## Never ship

Check these before you finish. A UI audit also uses this table as its mobile checklist.

| Never | Instead |
| --- | --- |
| `user-scalable=no` or `maximum-scale=1` | 16px inputs: fix the cause |
| Ungated `:hover` | `@media (hover: hover) and (pointer: fine)` |
| `100vh` for an app shell or bottom-pinned UI | `100dvh` |
| `100dvh` on a marketing hero | `100svh` (no layout shift on scroll) |
| Press feedback on `click` only | `:active` / `pointerdown` |
| `touchmove` + `preventDefault()` to stop overscroll | `overscroll-behavior` |
| `user-select: none` on `body` | Only on controls |
| `touch-action: none` on something the user needs to scroll past | `pan-x` / `pan-y` |
| `env(safe-area-inset-*)` without `viewport-fit=cover` | Add the meta tag or the value is `0` |
| One `theme-color` for both schemes | One per `prefers-color-scheme` |
| User-agent sniffing to detect touch | `(hover)` / `(pointer)` media queries |
| Declaring it fixed from device emulation | Real hardware |

## Output

Apply the fixes. Then add a few lines at most:

- What was wrong: the symptom from the table and the reason in one line.
- What changed: the file and the declaration, one line each.
- What needs a phone: which fixes you verified from code and which the user must test on hardware.

The code is the deliverable. If a fix needs a device test, say so. Do not claim it is fixed.
