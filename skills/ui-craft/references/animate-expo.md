# Animation in React Native and Expo

This reference applies only to React Native and Expo projects. For web animation, read [animate.md](animate.md). It turns a request for motion into an implementation with Reanimated, Gesture Handler, Expo Router, and expo-haptics that works on a real device, not only in the simulator or on a flagship phone in dev mode.

Mobile changes three things about animation:

1. There is no hover. Each affordance that the web puts in hover must live in press, position, or nowhere.
2. There are two runtimes. Worklets (Reanimated 4) make this explicit. The React Native runtime renders React and runs the app logic. The UI runtime runs worklets on each frame. Optional worker runtimes do background work. An animation that touches the React Native runtime stutters as soon as the app does something else. The craft is to keep motion on the UI runtime.
3. The finger of the user is on the element. Gestures are the main input, so interruptibility and velocity handoff are the baseline, not polish.

There are two failure modes. The worse one is motion on something that must not animate. Sometimes the correct result is no code. The second one is the right motion on the wrong thread: a `setState` per frame, a `PanResponder`, an animated `height`. It looks fine in dev on your phone and drops to 20fps on a three-year-old Android phone.

Make the decision yourself. Do not give the user a menu of motion options. State the reason in one line and write the code.

## Rules

1. Do the steps in order. Steps 1 and 2 decide if the element animates at all.
2. Use Reanimated, not the core `Animated` API. Core `Animated` cannot run gesture logic (thresholds, release springs) on the UI thread, and `useNativeDriver` accepts only transform and opacity. Reanimated worklets run on the UI thread and continue while JavaScript is busy.
3. Take curves and spring configurations from the tables below. Do not approximate.
4. Reduced motion is part of the animation. Do not leave it for later.
5. Judge feel on a release build on the slowest supported device. Nothing else counts as verified.

## 1. Should it animate?

The mobile version of the frequency gate in SKILL.md:

| Frequency | Decision |
| --- | --- |
| 100+ times/day: tab switches, keyboard open/close, scrolling, toggles in settings | No animation. Platform default or nothing. Stop here. |
| Tens of times/day: press feedback, list navigation, row selection | Near-imperceptible only: under 150ms, or nothing |
| Occasional: sheets, modals, toasts, onboarding steps | Standard animation |
| Rare / first-time: success states, empty-state illustrations, celebration | The delight budget lives here |

Tab switches never slide. Tabs are peers, not a hierarchy. A slide suggests depth that does not exist, and the user pays for it many times per session. Use `animation: 'none'`. If the request fails the gate, say so and do not write it.

## 2. What is the purpose?

Name it before you continue: feedback, spatial consistency, state indication, prevention of a jarring change, explanation, or delight (rare tier only). If you cannot name it, do not build it.

## 3. Pick the tool

Go down the table. Stop at the first row that fits.

| Need | Tool |
| --- | --- |
| A state-driven change with no gesture: press, toggle, color, a value flipping | Reanimated CSS transition (`transitionProperty` in the style) |
| Loop, multi-stage, or plays on mount with no state change | Reanimated CSS animation (`animationName` keyframes) |
| An element mounting or unmounting, or a list reflowing | Layout animations (`entering` / `exiting` / `itemLayoutAnimation`) |
| Anything a finger touches, or anything derived from scroll | `useSharedValue` + `Gesture` + `useAnimatedStyle` |
| Screen to screen | Native stack options in Expo Router. Never hand-roll this |
| A bottom sheet that is its own screen | `presentation: 'formSheet'`: a real UISheetPresentationController, free and correct |
| Tab bar | `NativeTabs` (from `expo-router/unstable-native-tabs`): the platform's real tab bar, its behaviors and transitions included |
| Context menu, press-and-hold preview | `Link.Menu` / `Link.Preview` (Expo Router, iOS-only): native menus and peek, never rebuilt in JS |
| Header that collapses into a large title | `headerLargeTitleEnabled` on the native stack (iOS-only; `headerLargeTitle` is deprecated), not a scroll worklet |
| Pull to refresh | `RefreshControl`: hand-roll only when it is a signature interaction (see the threshold recipe) |
| UI that tracks the keyboard | `react-native-keyboard-controller`: the keyboard's real position, frame by frame, on the UI thread |
| Vector illustration, celebration, empty state | Lottie: for illustration only, never for UI state |
| A huge animated scene, freeform drawing | `@shopify/react-native-skia`: a canvas, for when the view hierarchy itself is the bottleneck |

Use a shared value only when the value is continuous or interruptible. A press scale is a CSS transition. A drag is a shared value. A worklet for a two-state toggle is like a motion library for a fade.

Dependencies: use the packages that the project already has. To add one, ask the user first (SKILL.md, guard rule 3). Then install it with `npx expo install <package>`, which picks the version that matches the SDK of the project. Plain `npm install` does not.

| Need | Package |
| --- | --- |
| Animation | `react-native-reanimated` + `react-native-worklets` |
| Gestures | `react-native-gesture-handler` |
| Navigation, sheets, native tabs, menus | `expo-router` |
| Haptics | `expo-haptics` |
| Keyboard-following UI | `react-native-keyboard-controller` (needs `KeyboardProvider` at the root, see the keyboard recipe) |
| Illustration, celebration | `lottie-react-native` |
| Very large animated scenes, custom drawing | `@shopify/react-native-skia` |

## 4. Pick the properties

- `transform` and `opacity` are free. Everything else is a layout pass. `width`, `height`, `margin`, `padding`, `flex`, `top`, `left`, and `gap` run Yoga again on each frame for that node and its siblings.
- One exception: an absolutely positioned element with no children, such as a tab pill or a progress bar fill. It is out of the flow, so nothing else needs a new layout. Animating `width` keeps the corner radius. `scaleX` distorts it.
- Never use `scale(0)`. Start from `scale(0.9–0.97)` with `opacity: 0`.
- `transform` is an array, and the order matters. `[{ translateY }, { scale }]` scales after the move. In reverse order, the translation is scaled too. Keep the translation first unless you want the multiplication.
- Android shadows are `elevation`, and an animated elevation renders the shadow again on each frame. Animate the opacity of a layer that already has the shadow.
- Never animate the intensity of `BlurView`. On Android it renders the blur again on each frame. Crossfade the opacity of a static `BlurView`.
- Percentages work in `translate` and use the size of the element. `translateY('100%')` moves a sheet by its own height, whatever its content.

## 5. Timing or spring

If a finger drags, flings, or releases the element, use a spring. Press feedback is a discrete state change and uses timing. Springs keep their velocity through an interruption. Timing curves restart. Everything else uses timing.

The Reanimated spring takes the two designer parameters of Apple directly. Use this form, not mass, stiffness, and damping:

| Interaction | Config |
| --- | --- |
| Default settle, no overshoot | `{ duration: 400, dampingRatio: 1 }` |
| Reposition / snap back after a drag | `{ duration: 400, dampingRatio: 0.8, velocity }` |
| Sheet, drawer | `{ duration: 300, dampingRatio: 0.8, velocity }` |
| Must not pass a hard edge | add `overshootClamping: true` |

Use bounce only when the gesture had momentum.

Easing for everything without a finger on it: `ease-out` to enter or exit, `ease-in-out` to move on screen, `linear` for constant motion, and `ease-out` by default. Never use `ease-in` on UI. The built-in curves of Reanimated are as weak as those of CSS. Use these:

```js
import { Easing } from 'react-native-reanimated';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);      // strong ease-out for UI
const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);  // on-screen movement
const EASE_SHEET = Easing.bezier(0.32, 0.72, 0, 1);    // iOS sheet curve
```

| Element | Duration |
| --- | --- |
| Press feedback | 100–150ms |
| Toggle, chip, small state change | 150–200ms |
| Sheet, modal, drawer | spring, ~300ms perceived |
| Screen transition | the platform default, do not override it |

Mobile UI animations stay under 300ms, as on the web. The transitions of the platform are longer (an iOS push takes 350ms). Match the platform for navigation, and be faster everywhere else.

## 6. Keep it off the JavaScript thread

This is the mobile craft, and most React Native motion fails here.

- Never call `setState` from a gesture or scroll handler. One React render per frame is the biggest cause of jank in React Native apps. Use a shared value and `useAnimatedStyle`, and React never renders.
- Never schedule work on the React Native runtime in `onUpdate` or a scroll handler. `scheduleOnRN(fn, ...args)` from `react-native-worklets` replaces the deprecated `runOnJS(fn)(...args)` in Reanimated 4. It queues a call on the React Native runtime, and in `onUpdate` that happens 60 to 120 times per second. Put it in `onEnd`, or in a `useAnimatedReaction` that fires when a value crosses a threshold.
- Never read a shared value during render (`translateY.get()` in JSX). It is a snapshot that never updates, and it goes out of sync without a warning. Never write one during render either. The write fires during reconciliation, and a render that you did not cause repeats it. Touch shared values only in worklets, handlers, and effects.
- Use `.get()` and `.set()`, not `.value`. The API is the same, but the React Compiler cannot see through direct `.value` access. The Reanimated docs call `get` and `set` the compiler-safe way. `set` also takes a functional update: `sv.set((v) => v + 1)`.
- A function that a worklet calls needs `'worklet'` as its first line. Otherwise it throws at runtime on the device, but works in the debugger.

## 7. Press, not hover

Redesign each hover affordance from the web. Do not port it.

- Show feedback on press-in and commit on press-out. If nothing shows until the tap is complete, the app feels dead.
- Use `scale: 0.97` in 100 to 150ms on each pressable, with `Pressable` and a CSS transition. `scale` moves the label and the icons with it, so the press looks physical.
- The touch target is at least 44×44pt (48dp on Android). If the visual is smaller, add `hitSlop`. Do not make the visual larger.
- Set `pressRetentionOffset`, so that a finger that drifts a few pixels does not cancel a press.
- Use the Android ripple only in a Material-styled app. In a custom design, the same scale on both platforms is more coherent.

## 8. Haptics

Mobile has a sense that the web does not have. Use it rarely, and the app feels expensive. Use it everywhere, and users turn it off.

| Moment | Call |
| --- | --- |
| A value ticks past a step: picker, slider detent, segmented control | `Haptics.selectionAsync()` |
| Something snaps home, a sheet detent catches, a drag commits | `Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)` |
| A heavy object lands, a destructive action fires | `Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)` |
| Operation succeeded or failed | `Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success / Error)` |

Three absolute rules:

- Fire the haptic on the same frame as the visual. A haptic that lags behind its animation reads as a glitch. Fire it at the causal moment (the detent catches), not when the animation finishes.
- Fire one haptic per meaningful event: a step, a snap, a commit. Never on scroll, never per frame, never on an entrance animation that the user did not cause.
- A haptic is never the only feedback. Many users turn haptics off, and most Android hardware is silent. The visual must work alone.

From a worklet, schedule haptics on the React Native runtime: `scheduleOnRN(Haptics.selectionAsync)`.

## 9. Reduced motion and accessibility

```jsx
import { useReducedMotion, ReduceMotion, withSpring } from 'react-native-reanimated';

const reduced = useReducedMotion();
const y = useSharedValue(reduced ? 0 : SHEET_HEIGHT);

// or let each animation decide
withSpring(0, { duration: 300, dampingRatio: 0.8, reduceMotion: ReduceMotion.System });
```

Reduced motion means fewer and gentler animations, not zero. Keep opacity and color changes that explain a state change. Remove translation, scale, parallax, and overshoot. Screen transitions become `animation: 'fade'`.

Text scales. `allowFontScaling` is on by default, so a height that you measured at the default text size is wrong at 200%. Never animate to a fixed height. Measure with `onLayout`, or animate a transform.

## Setup that breaks motion without a warning

When "the animation does not run", check these first:

- Install through Expo so that the versions match the SDK: `npx expo install react-native-reanimated react-native-worklets` (with user approval). In an Expo project, `babel-preset-expo` configures the worklets Babel plugin, so `babel.config.js` needs no change. Only a bare React Native project without that preset adds the plugin by hand, and there it must be the last plugin in the list. A missing or misplaced plugin throws `Failed to create a worklet` at runtime.
- `GestureHandlerRootView` must wrap the app. Otherwise gestures do nothing, with no error.
- Reanimated 4 requires the New Architecture.
- Expo Go is not a performance environment. Judge feel in a release build. The JavaScript thread of a dev build is slow enough to hide exactly the problems that you look for.

## 120fps

On ProMotion iPhones, third-party animations are limited to 60fps unless `CADisableMinimumFrameDurationOnPhone` is set. Recent Expo SDKs set it by default. Make sure that it is there, and add it if not:

```json
{ "expo": { "ios": { "infoPlist": { "CADisableMinimumFrameDurationOnPhone": true } } } }
```

The frame budget is then 8ms, not 16. This is one more reason why an animation on the UI thread matters more on mobile than on the web.

## Never ship

| Never | Instead |
| --- | --- |
| `PanResponder` | `Gesture.Pan()` from gesture-handler |
| `setState` in a gesture or scroll handler | shared value + `useAnimatedStyle` |
| `runOnJS` (deprecated in Reanimated 4) | `scheduleOnRN` from `react-native-worklets` |
| `scheduleOnRN` per frame | `onEnd`, or `useAnimatedReaction` at a threshold |
| Reading or writing a shared value during render | `.get()` / `.set()` in worklets, handlers, effects |
| Core `Animated` for anything a finger touches | Reanimated |
| Animating `height` / `width` / `margin` / `flex` / `top` | `transform` + `opacity` (absolute, childless elements exempt) |
| Animating `BlurView` intensity or Android `elevation` | crossfade a static layer |
| `entering` on a virtualized list row | animate the container, or `itemLayoutAnimation` |
| A screen transition rebuilt in JS | native stack `animation` |
| Sliding between tabs | `animation: 'none'` |
| `Easing.in(...)` on a UI element | `Easing.bezier(0.23, 1, 0.32, 1)` |
| `scale(0)` entrance | `scale(0.95)` + `opacity: 0` |
| Distance-only dismissal threshold | velocity or distance: a flick is enough |
| Hard stop at a boundary | rubber-band resistance |
| A haptic per frame, or as the only feedback | one per commit, always paired with a visual |
| Judging feel in Expo Go or the simulator | release build, slowest supported device |

## Output

Write the code. Then add a few lines at most:

- The gate result: the frequency tier and the purpose. Say what you rejected and why.
- The parts: tool, properties, spring or curve with duration, thread.
- What to check by feel on a device. You cannot judge gestures, velocity handoff, and haptic timing from code. Name what to try: flick it, interrupt it during the motion, reverse it, run it on the slowest Android phone available.

# Recipes

Start from the recipe that matches the request, then adapt it.

## Setup that the recipes assume

The recipes need these packages. Install missing ones only with user approval:

```bash
npx expo install react-native-reanimated react-native-worklets react-native-gesture-handler expo-haptics
```

`react-native-keyboard-controller` is only for the keyboard recipe. `GestureHandlerRootView` wraps the app once. In Expo Router, it goes in the root `_layout`:

```jsx
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack />
    </GestureHandlerRootView>
  );
}
```

Imports and constants that all recipes below share:

```js
import { useState, useEffect, useMemo } from 'react';
import Animated, {
  useSharedValue, useAnimatedStyle, useAnimatedScrollHandler, useAnimatedReaction,
  withSpring, withTiming, cancelAnimation, interpolate, Extrapolation, Easing,
  FadeInDown, FadeOutDown, LinearTransition,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);      // strong ease-out for UI
const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);  // on-screen movement
const EASE_SHEET = Easing.bezier(0.32, 0.72, 0, 1);    // iOS sheet curve
```

Three conventions apply to all recipes:

- Read and write shared values with `.get()` and `.set()`. The Reanimated docs recommend this form for React Compiler support.
- `scheduleOnRN(fn, ...args)` replaces the deprecated `runOnJS(fn)(...args)` for calls from a worklet to the React Native runtime.
- Gestures are wrapped in `useMemo`. A gesture that is built again on each render can attach the recognizer again and drop a drag in progress.

Gesture Handler v3: Expo installs v2, and the recipes use its `Gesture.Pan()` builder. If the project already uses v3, the builder is legacy. Each gesture is then a hook with one configuration object. `onStart` becomes `onActivate`, `onEnd` becomes `onDeactivate`, and the `success` flag is replaced by `event.canceled` (inverted). The hook manages its own identity, so remove the `useMemo`:

```jsx
const pan = usePanGesture({
  activeOffsetY: [-10, 10],
  onActivate: () => { context.set(translateY.get()); },
  onUpdate: (e) => { translateY.set(context.get() + e.translationY); },
  onDeactivate: (e) => { /* settle with withSpring as below */ },
});
```

## Two worklets that you need everywhere

Momentum projection decides where a flick was going, so a fast short swipe commits and a slow long one does not. Rubber-banding makes a boundary resist instead of a hard stop.

```js
// Where the finger would come to rest if it kept decelerating.
// Apple's exponential-decay form, not the v²/2a from physics class.
function project(velocity, decelerationRate = 0.998) {
  'worklet';
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

// The further past the edge, the less the element follows.
function rubberband(overshoot, dimension, constant = 0.55) {
  'worklet';
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}
```

## Press feedback

Use this on each pressable in the app. It passes the frequency gate only because it is almost invisible: 120ms and a 3% scale, inside the press budget of 100 to 150ms. It needs no gesture and no shared value. A CSS transition is the whole implementation.

```jsx
import { useState } from 'react';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';
import { Pressable, StyleSheet } from 'react-native';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function PressableScale({ onPress, style, children }) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      pressRetentionOffset={16}
      style={[style, styles.press, pressed && (reduced ? styles.dimmed : styles.pressed)]}
    >
      {children}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  press: {
    opacity: 1,
    transform: [{ scale: 1 }],
    transitionProperty: ['transform', 'opacity'],
    transitionDuration: '120ms',
    transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
  },
  pressed: { transform: [{ scale: 0.97 }] },
  dimmed: { opacity: 0.8 },
});
```

Import `cubicBezier(…)` from Reanimated for a custom curve. The CSS string `'cubic-bezier(0.23, 1, 0.32, 1)'` throws `Invalid predefined timing function` when the component renders. Only keywords such as `'ease'`, `'ease-out'`, and `'linear'` work as strings.

`setState` is fine here, because it fires twice per press, not per frame. The style of the button stays on the pressable, so `flex`, margins, and the touch area still work. Pass a plain style without `transform` or `opacity`, because the press styles replace them. `pressRetentionOffset` prevents a cancel when the finger drifts a little. Add `hitSlop` only when the visual is smaller than 44pt, such as a bare icon. On a full-size button, it takes taps from the neighbors.

## Bottom sheet that the user can drag to dismiss

If the sheet is its own destination, use `presentation: 'formSheet'` (see "Screen transitions") and get the real sheet of the platform. Build this recipe only when the sheet must live inside an existing screen.

```jsx
const translateY = useSharedValue(0);
const context = useSharedValue(0);

const pan = useMemo(() => Gesture.Pan()
  .activeOffsetY([-10, 10])   // let a horizontal swipe win; require intent before committing
  .onStart(() => {
    cancelAnimation(translateY);     // stop a running spring so the grab doesn't jump
    context.set(translateY.get());   // start from the current on-screen value, not from 0
  })
  .onUpdate((e) => {
    const next = context.get() + e.translationY;
    // downward is free; upward past the top resists
    translateY.set(next >= 0 ? next : rubberband(next, HEIGHT));
  })
  .onEnd((e) => {
    const projected = translateY.get() + project(e.velocityY);
    if (projected > HEIGHT * 0.4) {
      translateY.set(withSpring(HEIGHT, {
        duration: 300, dampingRatio: 1, velocity: e.velocityY, overshootClamping: true,
      }, (finished) => { if (finished) scheduleOnRN(onClose); }));
    } else {
      translateY.set(withSpring(0, { duration: 300, dampingRatio: 0.8, velocity: e.velocityY }));
      scheduleOnRN(Haptics.impactAsync, Haptics.ImpactFeedbackStyle.Light);   // it snapped home
    }
  }), [onClose]);

const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.get() }] }));
```

Four details separate this from a bad drag:

- `onStart` captures the current value. Without it, a sheet that the user grabs during an animation teleports. The animation must continue from the place where the eye last saw it.
- Velocity decides, not distance. With `project()`, a quick flick dismisses even a few pixels down. A required travel of 40% makes the sheet feel heavy.
- The velocity goes to the spring, so there is no seam between the release and the animation. This detail separates "fluid" from "fine".
- `overshootClamping` on dismissal. Otherwise the sheet springs past the bottom of the screen and shows a gap.

The backdrop comes from the same value, so it is always in sync and costs nothing:

```jsx
const backdropStyle = useAnimatedStyle(() => ({
  opacity: interpolate(translateY.get(), [0, HEIGHT], [1, 0], Extrapolation.CLAMP),
}));
```

## Swipe to delete a row

gesture-handler ships [`ReanimatedSwipeable`](https://docs.swmansion.com/react-native-gesture-handler/docs/components/reanimated_swipeable/), which already does swipe-to-reveal actions on the UI thread: thresholds, overshoot, and open and close methods. Use it when the row shows action buttons. Build the gesture yourself only for a different interaction, such as swipe-to-commit with momentum projection:

```jsx
const x = useSharedValue(0);
const context = useSharedValue(0);

const pan = useMemo(() => Gesture.Pan()
  .activeOffsetX([-10, 10])   // must declare the axis, or it fights the vertical scroll
  .onStart(() => { cancelAnimation(x); context.set(x.get()); })   // grab mid-spring continues from where the row is, not from 0
  .onUpdate((e) => { x.set(Math.min(0, context.get() + e.translationX)); })
  .onEnd((e) => {
    const projected = x.get() + project(e.velocityX);
    if (projected < -SWIPE_THRESHOLD) {
      x.set(withTiming(-WIDTH, { duration: 200, easing: EASE_OUT }, (f) => {
        if (f) scheduleOnRN(onDelete, id);
      }));
    } else {
      x.set(withSpring(0, { duration: 300, dampingRatio: 1, velocity: e.velocityX }));
    }
  }), [onDelete, id]);
```

If a card can leave to both sides, change three lines of the recipe: remove the `Math.min(0, …)` limit in `onUpdate`, use the `dismiss` test below, and exit to `side * WIDTH`. Compare the direction too. With `Math.abs(projected)`, a hard flick back to cancel projects past the opposite threshold and dismisses the card on the other side. Dismiss only toward the side where the card already is, and let a flick back win over distance:

```js
const side = Math.sign(x.get());
const flickedBack = Math.sign(e.velocityX) === -side && Math.abs(e.velocityX) > 200;
const dismiss = !flickedBack && side * (x.get() + project(e.velocityX)) > SWIPE_THRESHOLD;
```

The list closes the gap that the deleted row left, not the row:

```jsx
const ROW_CLOSE = LinearTransition.duration(200);   // module scope: builders rebuilt in render cost every re-render

<Animated.FlatList data={items} itemLayoutAnimation={ROW_CLOSE} ... />
```

`activeOffsetX` is the mobile-specific part. A pan handler in a scroll view without a declared axis takes vertical scrolls. The list then feels broken, and it looks like a scroll bug, not a gesture bug.

## Collapsing header on scroll

```jsx
const scrollY = useSharedValue(0);
const onScroll = useAnimatedScrollHandler((e) => { scrollY.set(e.contentOffset.y); });

const titleStyle = useAnimatedStyle(() => ({
  opacity: interpolate(scrollY.get(), [0, 60], [1, 0], Extrapolation.CLAMP),
  transform: [{ translateY: interpolate(scrollY.get(), [0, 60], [0, -12], Extrapolation.CLAMP) }],
}));

<Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16}>
```

Never animate the `height` of the header to collapse it. That runs a layout pass on the header and everything below it on each scroll frame. This animation always stutters, because it competes with the scroll. Give the container a fixed height and translate the content inside it, with `overflow: 'hidden'` to clip it.

`Extrapolation.CLAMP` is necessary. Without it, scroll past 60 keeps moving `translateY` past −12, and the title slides out of its container.

## List entrances

```jsx
// The Reanimated docs recommend building layout animations outside components,
// or in useMemo. An inline chain in JSX rebuilds the builder on every render.
// A per-index delay can't live at module scope, so the row memoizes its own:
function Row({ item, index }) {
  const entering = useMemo(() => FadeInDown.duration(250).delay(index * 40), [index]);
  return <Animated.View entering={entering}>{/* ... */}</Animated.View>;
}

{items.map((item, i) => <Row key={item.id} item={item} index={i} />)}
```

Stagger by 30 to 80ms. Longer feels slow, and shorter looks simultaneous.

Never put `entering` on a row inside `FlatList`, `FlashList`, or any virtualized list. Rows are recycled, so the animation fires again each time a row scrolls back into view, and the list flickers while the user scrolls. Animate the list container once on mount, or use `itemLayoutAnimation` only for reflow.

Entrance animations are for content that the user asked for and waits for. A list that the user scrolls past all day is already there.

## Keyboard-synced UI

This needs its own module and a provider ([Expo keyboard guide](https://docs.expo.dev/guides/keyboard-handling/)). Add the module only with user approval:

```bash
npx expo install react-native-keyboard-controller
```

```jsx
import { KeyboardProvider } from 'react-native-keyboard-controller';

// Root _layout, next to GestureHandlerRootView. Hooks below do nothing without it.
<KeyboardProvider>
  <Stack />
</KeyboardProvider>
```

```jsx
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';

const { height } = useReanimatedKeyboardAnimation();   // 0 → -keyboardHeight, on the UI thread
const footerStyle = useAnimatedStyle(() => ({ transform: [{ translateY: height.get() }] }));
```

Never build this from `Keyboard.addListener` and a timing animation. The keyboard uses a private system curve, and the event arrives on the JavaScript thread after the keyboard already started to move. Any duration that you pick lags or leads visibly. The UI must follow the real position of the keyboard on each frame.

## Tab or segmented indicator

Measure once, then animate transforms.

```jsx
const [layouts, setLayouts] = useState({});   // measured with onLayout, not per frame
const x = useSharedValue(0);
const w = useSharedValue(0);

useEffect(() => {
  const l = layouts[active];
  if (!l) return;
  x.set(withTiming(l.x, { duration: 250, easing: EASE_IN_OUT }));
  w.set(withTiming(l.width, { duration: 250, easing: EASE_IN_OUT }));
}, [active, layouts]);

const pillStyle = useAnimatedStyle(() => ({
  transform: [{ translateX: x.get() }],
  width: w.get(),
}));
```

This is the allowed `width` animation. The pill is absolutely positioned and has no children, so nothing else needs a new layout, and its corner radius stays. `scaleX` distorts the corners into ovals.

Use `ease-in-out`, because the pill moves across the screen. It does not enter or leave. Fire `Haptics.selectionAsync()` on the press, not when the pill lands.

## Screen transitions (Expo Router)

Configure the native stack. Never build a screen transition again in JavaScript. The native one runs on the platform side, keeps the interactive back gesture, and matches each other app on the device.

```jsx
<Stack screenOptions={{ animation: reduced ? 'fade' : 'default' }}>
  <Stack.Screen name="settings" options={{ animation: reduced ? 'fade' : 'slide_from_right', animationMatchesGesture: true }} />
  <Stack.Screen name="compose" options={{ presentation: 'modal' }} />
  <Stack.Screen name="filter" options={{
    presentation: 'formSheet',
    sheetAllowedDetents: 'fitToContents',
    sheetGrabberVisible: true,
  }} />
</Stack>
```

| Navigation | Option |
| --- | --- |
| Deeper into a hierarchy | `animation: 'default'`: the platform push, unmodified |
| A self-contained task the user can abandon | `presentation: 'modal'` |
| A short interruption: picker, filter, share | `presentation: 'formSheet'` with detents |
| Between tabs | `animation: 'none'` |
| Reduced motion | `animation: 'fade'` |

`animationMatchesGesture: true` makes the iOS back swipe run your transition in reverse under the finger, instead of the default push. Set it each time that you set a custom `animation`. Otherwise the drag back looks like a different app than the push forward.

`formSheet` is native on both platforms, but it is not the same on both. The [Expo modal docs](https://docs.expo.dev/router/advanced/modals/#form-sheet-presentation) have the full list:

- Android allows at most three detents. A longer `sheetAllowedDetents` array works on iOS and is cut without a warning on Android. Design for three.
- `sheetGrabberVisible` is iOS-only. Android shows no grabber, so it cannot be the only sign that the sheet can be dragged.
- Android form sheets cannot contain native headers or nested stacks. Keep the content of the sheet to one screen. If it needs its own navigation, use `presentation: 'modal'`.
- `fitToContents` needs content with an explicit size. A `flex: 1` root has no intrinsic height to fit, so size the content or the detent is wrong.

## Toast

```jsx
// Module scope: layout-animation builders live outside the component.
const TOAST_ENTER = FadeInDown.duration(300).easing(EASE_OUT);
const TOAST_EXIT = FadeOutDown.duration(250).easing(EASE_OUT);

<Animated.View
  entering={TOAST_ENTER}
  exiting={TOAST_EXIT}
  style={{ position: 'absolute', bottom: insets.bottom + 16, left: 16, right: 16 }}
/>
```

- The 300ms limit applies here too. The web exception is the 400ms toast of Sonner. On native, a toast is not invited, so it is quicker and quieter than motion that the user asked for.
- It exits the way it entered. A toast that enters from the bottom and leaves to the side reads as two different elements.
- The exit is about 20% faster than the entry. The user already read it. The arrival deserves the time, and the departure does not.
- Always use safe area insets. A toast at `bottom: 16` sits under the home indicator on each modern iPhone.

If toasts stack and the list reflows, add `itemLayoutAnimation` and tune the opacity against the reflow by eye. No formula exists for that pair. Look at it again the next day.

## Fire something once at a threshold

When a crossing point matters (a detent, a snap, a pull-to-refresh that arms), do not poll it from JavaScript and do not call `scheduleOnRN` on each frame.

```jsx
const armed = useSharedValue(false);

useAnimatedReaction(
  () => pullDistance.get() > REFRESH_THRESHOLD,
  (isArmed, wasArmed) => {
    if (isArmed !== wasArmed) {
      armed.set(isArmed);
      scheduleOnRN(Haptics.impactAsync, Haptics.ImpactFeedbackStyle.Light);
    }
  }
);
```

The comparison runs on the UI thread on each frame. The JavaScript call happens twice per pull. Use this pattern for each "do something when the animation reaches X".
