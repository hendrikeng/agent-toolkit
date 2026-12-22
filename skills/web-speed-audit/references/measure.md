# Measure a page

The values are from a simulated phone or desktop on this computer. Use them to compare two versions. They do not predict the values of real users.

## Set up

1. Create the work directory with `d=$(mktemp -d "${TMPDIR:?}/webspeed.XXXXXX")`. Register its removal at once, and remove only `"${d:?}"`.
2. Choose the ports before the build, because many frameworks write public addresses into the build. Read each package script before you use it. Scripts and frameworks can load `.env` files.
3. Make the production build with `agent-heavy --`. Never measure a development server.
4. Start the build on `127.0.0.1`, with a local or test backend that has synthetic data. Start each process with `env -i` and only the variables that it needs, in the network block that [the API Audit measuring guide](../../api-audit/references/measure.md) describes. Record the process ID.
5. Find out if the local server compresses files. If production compresses and the local server does not, put a small compressing proxy in front of it, in the work directory. Uncompressed files make each time on the slow connection wrong. The proxy must pass event streams on without a delay.
6. If production uses HTTP/2, let the proxy use it too, with a test certificate. The script accepts test certificates of local hosts.
7. If the page needs a sign-in, save a session as the layout shift procedure of [UI Audit](../../ui-audit/references/layout-shift.md) says. Pass its path in `AUTH`. With a disposable database, you can create a test session yourself. Use the same type of session as production, because another type can turn off server rendering. If the server reads a cookie with the screen size, save one session for each profile.

The script is `scripts/page-speed.cjs` in this skill. It needs `@playwright/test` in `APP_DIR`. Chromium does not start in the macOS sandbox, so follow the Toolkit sandbox rules.

## Measure

```sh
D="$d" APP_DIR=<app directory> node <skill>/scripts/page-speed.cjs measure http://127.0.0.1:3000/ home-old
```

| Option | Effect |
| --- | --- |
| `--desktop` | Uses 1440 px and a fast connection. The default is a phone at 390 px with touch, a phone user agent, a pixel density of 1.75, slow 4G, and a CPU that is 4 times slower. |
| `--runs 3` | Sets the number of cold loads. The default is 5. |
| `--ready <selector>` | Reports when the first element that matches starts to react (`readyMs`). It works with React and Vue 3. In Vue, name an element that has its own event handler. |
| `--click <selector>` | Clicks one element after the load and measures the slowest event. Use a control that changes no data, or use disposable data. For example, opening a message can mark it as read. |
| `--click-ready <selector>` | With `--click`, reports the time from the press until this element is visible (`clickReadyMs`). |

The script loads the page once before the first run, so that no run meets a cold server. Each run starts with an empty browser cache. The terminal shows the median, the lowest, and the highest value, the parts of the LCP, the bytes for each type, the LCP elements, the blocked hosts, and the page errors. For the first run, it also shows the requests with the longest server wait, the repeated requests, and the 10 largest files. The file `<label>.json` in the work directory has each request of each run, with its start and end.

- Run one measurement at a time. Parallel runs change each other's values.
- Check `status`, `finalUrl`, and `pageErrors` first. A redirect to the sign-in page is not the page that you want.
- Use `--ready` on the main control of each page that the server renders. A page can look complete seconds before it reacts to a tap.
- Read the request list in the file. Look for repeated requests, and for late requests that the first screen needs.
- If `settled` is `false`, requests were still open after 30 seconds. Name them in the report.
- Record the load average of the computer with each series. If the spread could change your conclusion, repeat the series when the computer is less busy.
- `blockingMs` counts long tasks from the first paint until about 3 seconds after the last request.
- The script blocks outside hosts. List them in the report. Their weight and their effect on the page are not in the result.
- `interactionMs` is one event on this computer. It is not the INP of real users. A value of 0 means less than 16 ms.
- The TTFB includes the simulated delay of the connection, but a local server answers faster than production. Compare it between versions only.
- To find the package behind a large file, use the bundle report of the bundler if the project has one. If not, read the source map or the manifest of the build. In Next.js with Turbopack, look for `.next/diagnostics/route-bundle-stats.json`, or run `next experimental-analyze --output`.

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
