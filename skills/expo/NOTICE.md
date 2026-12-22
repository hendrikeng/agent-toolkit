# Attribution

Vendored from [`expo/skills`](https://github.com/expo/skills), plugin `expo` version 1.17.11,
at revision `759923e0f388dbdab41d014a47fbf87a74bf6621` on 2026-12-22.

The upstream skills are MIT licensed. See `LICENSE` in this directory.

## Kept and dropped skills

- Adapted into `SKILL.md`: `expo-overview`. Its file `references/launch-without-dev-menu.md` is kept at `references/expo-overview/references/`, so the link from `expo-dev-client` still works.
- Kept as `references/<name>/GUIDE.md`: `expo-project-structure`, `expo-router`, `expo-native-ui`, `expo-ui`, `expo-design-system`, `expo-data-fetching`, `expo-dev-client`, `expo-upgrade`, `expo-examples`, `eas-app-stores`, `eas-update`, `eas-workflows`.
- Not copied: `expo-animation` (UI Craft already has the same `animate-expo` source), `eas-simulator`, `eas-observe`, `eas-update-insights`, `eas-hosting`, `expo-dom`, `expo-web-to-native`, `expo-module`, `expo-brownfield`, `expo-app-clip`, and the `expo-experiments` plugin.

## Local changes

- `SKILL.md` is Toolkit text. It replaces the `expo-overview` router and adds the Toolkit rules: SDK docs first, motion through UI Craft, project components first, no agent CLI and no `eas-cli@latest` without approval, no `agents:setup`, explicit authorization for EAS builds, submissions, updates, and workflow runs, and a `mktemp -d` directory in place of the fixed `/tmp/expo-ref` path of `expo-examples`.
- Each kept upstream `SKILL.md` is renamed to `GUIDE.md` and has no frontmatter. The text of the guides is unchanged. In the reference files, two links in `eas-app-stores/references/play-store.md` and `testflight.md` point to `../GUIDE.md#monitoring` instead of `../SKILL.md#monitoring`. The rename stops tools that search for nested `SKILL.md` files from loading each guide as a separate skill.
- `agents/openai.yaml` is not copied.
- `eas-workflows/scripts/fetch.js` and its `package.json` are not copied. The script fetches any URL and writes a cache into the installed skill directory. `SKILL.md` tells the agent to fetch the URLs with `curl` instead.

## Scripts

Two upstream scripts are kept. They use only built-in Node.js modules, start no process, and use no network.

- `references/expo-ui/scripts/list-components.js` reads the installed `@expo/ui` package in the project and prints the component names.
- `references/eas-app-stores/scripts/status-summary.cjs` reads EAS job JSON from standard input and prints a summary with only the safe fields.
