# Measure a page

The values are from a simulated phone or desktop on this computer. Use them to compare two versions. They do not predict the values of real users.

## Set up

1. Create the work directory with `d=$(mktemp -d "${TMPDIR:?}/webspeed.XXXXXX")`. Register its removal at once, and remove only `"${d:?}"`.
2. Make the production build with `agent-heavy --`. Never measure a development server.
3. Start the build on `127.0.0.1`, with a local or test backend that has synthetic data. Record the process ID.
4. Find out if the local server compresses files. If it does not, say so. Then also compress each file of the first load with Node `zlib`, in the format that production sends, and report that size.
5. If the page needs a sign-in, save a session as the layout shift procedure of [UI Audit](../../ui-audit/references/layout-shift.md) says. Pass its path in `AUTH`.

The script is `scripts/page-speed.cjs` in this skill. It needs `@playwright/test` in `APP_DIR`. Chromium does not start in the macOS sandbox, so follow the Toolkit sandbox rules.

## Measure

```sh
D="$d" APP_DIR=<app directory> node <skill>/scripts/page-speed.cjs measure http://127.0.0.1:3000/ home-old
```

| Option | Effect |
| --- | --- |
| `--desktop` | Uses 1440 px and a fast connection. The default is a phone at 390 px with touch, a phone user agent, a pixel density of 1.75, slow 4G, and a CPU that is 4 times slower. |
| `--runs 3` | Sets the number of cold loads. The default is 5. |
| `--click <selector>` | Clicks one element after the load and measures the slowest event. Use a control that is safe to click. |

The script loads the page once before the first run, so that no run meets a cold server. Each run starts with an empty browser cache. The result has the median, the lowest, and the highest value, the parts of the LCP, the five requests with the longest server wait, the bytes for each type, the 10 largest files, the LCP element, the blocked hosts, and the page errors.

- Run one measurement at a time. Parallel runs change each other's values.
- Check `status`, `finalUrl`, and `pageErrors` first. A redirect to the sign-in page is not the page that you want.
- The script blocks outside hosts. List them in the report. Their weight and their effect on the page are not in the result.
- `interactionMs` is one event on this computer. It is not the INP of real users. A value of 0 means less than 16 ms.
- The TTFB of a local server is lower than in production. Compare it between versions only.
- To find the package behind a large file, use the bundle report of the bundler if the project has one. If not, read the source map or the manifest of the build.

## Look check

Before the first fix, save the look of each page at 390 px and 1440 px:

```sh
D="$d" APP_DIR=<app directory> node <skill>/scripts/page-speed.cjs shot http://127.0.0.1:3000/ home-look
```

1. Save a second set of the unchanged page, and run `compare home-look home-look2`. If they differ, a part of the page changes by itself, for example a date or a carousel. Hide only that part with `--mask <selector>`, list it in the report, and save both sets again.
2. After each fix, save a new set and compare it with the first one. Never replace the first set.
3. The result is `same` only if no pixel changed. For `DIFFERENT`, `strongest` is the largest color change from 0 to 255, and `top` and `bottom` give the rows of the image. Open both images and look there.
4. If the look changed, the fix is wrong. A recompressed image always differs. For such a fix, compare a second time with `--mask` on that image, and show the user the old and the new image. The user decides.

The check does not cover hover, focus, open menus, or motion. Look at the states that the fix touches in the browser.

## Keep or revert

Keep the old build and the new build in two directories. Measure them in alternating order, old then new, five times each, with `--runs 1` and a new label each time. The noise is the highest value minus the lowest value of the old build.

Keep a fix only if all of these are true:

- The target value is better in each pair, and the median gain is larger than the noise. For bytes, one comparison is enough, because bytes do not vary.
- No other value got worse by more than its noise.
- The look check passes, and there are no new page errors.
- The accessibility checks of the project still pass.

## Clean up

Do this also when a step fails: stop each server that you started by its process ID, and remove the work directory.
