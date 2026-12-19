# Visual details

Eleven details that make an interface look finished. Each one has a rule, a value, and the case where it does not apply.

Put new values in CSS variables or in the tokens of the project, for example radii, border colors, and surfaces. Do not write the same value into each component. The tokens of the project win over these values (guard rule 1).

## 1. Nested radius

When a rounded element sits inside another rounded element, the inner radius is the outer radius minus the gap. The gap is the padding plus the border width. The result is never below 0.

```css
.card { --radius: 24px; --gap: 8px; border-radius: var(--radius); padding: var(--gap); }
.card > .media { border-radius: max(0px, calc(var(--radius) - var(--gap))); }
```

Example: outer 24px, padding 8px, inner 16px.

## 2. Borders

Do not use a fixed gray, such as `#e5e5e5`, for borders and dividers. Use a translucent color, so the line fits each background.

```css
:root { --border: rgb(0 0 0 / 0.1); }
.dark { --border: rgb(255 255 255 / 0.1); }
```

Use an alpha from 0.08 to 0.12.

## 3. Colors in OKLCH

Write the palette in `oklch()`. Colors with the same role, for example all status colors or all category colors, get the same L value. They then look equally bright, and text on them reads the same.

Check the contrast of text on each of these colors: at least 4.5:1, or 3:1 for large text.

A new palette for the whole project is a design-system change. In an audit, put it under "Decisions for you". Do not put it in `fix all`.

## 4. Gradients

A gradient between two strong colors runs in OKLCH, so the middle does not turn gray.

```css
background: linear-gradient(in oklch 90deg, oklch(0.7 0.2 30), oklch(0.7 0.2 250));
```

## 5. Icons

- The stroke of an icon matches the weight of the text next to it: a thin stroke with regular text, a heavier stroke with bold text. Lucide uses `stroke-width`. Phosphor uses `weight`.
- Use one icon library in the project. Do not add a second one.

## 6. Horizontal scroll areas

In a carousel or a horizontal scroll row, fade the edge softly. Do not cut the cards off hard. Fade only the side where more content follows.

```css
.row { mask-image: linear-gradient(to right, transparent, #000 10%, #000 90%, transparent); }
```

At the start of the row, there is no content on the left, so fade only the right side.

## 7. Icon swap

When one icon replaces another, for example copy to check, menu to close, or play to pause:

- The old icon leaves with `filter: blur(4px)`, `opacity: 0`, and `scale(0.8)`.
- The new icon enters the opposite way, in about 200ms.
- With `prefers-reduced-motion: reduce`, use only a short opacity crossfade, with no blur and no scale.

```css
.icon { transition: opacity 200ms var(--ease-out), transform 200ms var(--ease-out), filter 200ms var(--ease-out); }
.icon[data-state="out"] { opacity: 0; transform: scale(0.8); filter: blur(4px); }
@media (prefers-reduced-motion: reduce) {
  .icon { transition: opacity 150ms linear; }
  .icon[data-state="out"] { transform: none; filter: none; }
}
```

## 8. Dark mode

Shadows are hard to see on a dark background. Show depth with surfaces:

- The page background is the darkest surface.
- Cards are a little lighter.
- Menus and dialogs are lighter again.
- Raised surfaces get a thin light top edge: `box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.06)`.
- Do not use pure black (`#000`) as a surface.

New surface tokens for the whole project are a design-system change. In an audit, put them under "Decisions for you".

## 9. Full height on a phone

For an area that fills the screen, use `100dvh`. If nothing may move while the user scrolls, use `100svh`. Keep `100vh` before it as the fallback for old browsers.

```css
.screen { height: 100vh; height: 100dvh; }
```

The [mobile reference](mobile-native.md) has the rest of the viewport rules.

## 10. Product photos with a white background

On a tinted surface, set `mix-blend-mode: multiply` on the image, so the white disappears. Do not do this in dark mode. There, use an image without a background (PNG or WebP with transparency), or put the photo on a light surface.

## 11. Line breaks in text

- Give headings, card titles, and other short text of up to about four lines `text-wrap: balance`, so the lines have a similar length.
- Give paragraphs `text-wrap: pretty`, so the last line does not hold one word alone.
- Do not use `balance` on long text, tables, or inputs. It costs layout time on long text.
- Browsers without support ignore both values and wrap as usual.

```css
h1, h2, h3, .card-title { text-wrap: balance; }
p { text-wrap: pretty; }
```

## Audit format

For each detail, report the place (`file:line`), the current value, and the change. If a detail is already correct, write "fine". If a detail does not occur in the project, write "not used".
