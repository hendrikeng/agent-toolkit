---
name: expo
description: Expo and EAS guidance. Use automatically when the repository depends on expo, or the task names Expo, Expo Router, or EAS. Covers routing, native UI, data fetching, development builds, SDK upgrades, and store releases. Not for web React or React Native without Expo. For motion, use ui-craft.
---

# Expo

This skill sends Expo and EAS work to the guide for the goal. The guides in `references/` are upstream Expo text. The Toolkit rules below take precedence over them.

## Start here

1. Make sure that this is Expo or EAS work. The task names Expo or EAS, or `package.json` has an `expo` dependency.
2. Read the SDK version from the `expo` version in `package.json`, and from `app.json` or `app.config.{js,ts}`. Many APIs and defaults differ by SDK.
3. Find the goal of the user and pick the guide from the table below. If the goal is not clear, ask. Read the guide before you write code.
4. Note if the project has committed `ios/` and `android/` directories. If it has, native projects exist (prebuild or bare), and the steps for config plugins and native setup differ.

## Toolkit rules

1. The Expo docs for the SDK of the project take precedence over this skill. Use the URL for that version, for example `https://docs.expo.dev/versions/v56.0.0/sdk/ui/` on SDK 56. The `latest` pages can describe APIs that the project does not have.
2. For motion and gestures, load `ui-craft` and read its `references/animate-expo.md`.
3. Project components take precedence over the rule in the guides to use `@expo/ui` first. A new dependency needs user approval.
4. Run the project's own Expo CLI with `npx --no-install expo <command>`, and install packages with `npx --no-install expo install <package>`. If the command is not found and the task allows an install, install the dependencies with the package manager of the project, and run the command again. Never fetch the latest `expo` package with `npx`. The guides use `npx --yes @expo/agent-cli@latest` and `npx --yes eas-cli@latest`. Run each one only after the user approves it for the project. Never run `agents:setup`. It installs a plugin and writes to the home folder.
5. EAS builds, submissions, updates, and workflow runs cost money and publish the app. Each one needs explicit authorization from the user.
6. Send feedback to Expo only after the user agrees.
7. The `eas-workflows` guide tells you to run `scripts/fetch.js`. The Toolkit does not include that script. Fetch the URL with `curl -fsSL <url>` instead.
8. An SDK upgrade is its own task. Use the `expo-upgrade` guide. Do not change versions by hand.
9. Some guides use fixed paths such as `/tmp/expo-ref`. Do not use them. Create the directory with `d=$(mktemp -d "${TMPDIR:?}/expo-ref.XXXXXX")`, and remove `"${d:?}"` when you finish, also after a failure. Use the `git clone` form of the guide, not `npx degit`.

## Guides

The guides name each other by their upstream skill names, for example `expo-router`. Read such a name as `references/<name>/GUIDE.md`. In a guide, `SKILL.md` means the `GUIDE.md` of that guide.

| Goal | Guide |
|---|---|
| Folder layout for a new Expo Router project. Never restructure an existing app to match it. | [`expo-project-structure`](references/expo-project-structure/GUIDE.md) |
| Screens, styling, semantic colors, native controls, SF Symbols, media, layout | [`expo-native-ui`](references/expo-native-ui/GUIDE.md) |
| Navigation: file-based routes, tabs, stacks, modals, sheets, links, headers | [`expo-router`](references/expo-router/GUIDE.md) |
| Native components from `@expo/ui`: SwiftUI on iOS, Jetpack Compose on Android | [`expo-ui`](references/expo-ui/GUIDE.md) |
| Design tokens, component conventions, audits for style drift | [`expo-design-system`](references/expo-design-system/GUIDE.md) |
| Network requests, React Query or SWR, caching, offline use, route loaders | [`expo-data-fetching`](references/expo-data-fetching/GUIDE.md) |
| Custom development builds | [`expo-dev-client`](references/expo-dev-client/GUIDE.md) |
| SDK upgrades and dependency conflicts | [`expo-upgrade`](references/expo-upgrade/GUIDE.md) |
| Integration examples that match the SDK version, for example Stripe, Clerk, or Supabase | [`expo-examples`](references/expo-examples/GUIDE.md) |
| Store builds and submissions, TestFlight, versions, store metadata | [`eas-app-stores`](references/eas-app-stores/GUIDE.md) |
| Over-the-air updates: configure, publish, test, debug | [`eas-update`](references/eas-update/GUIDE.md) |
| EAS Workflow YAML and CI/CD pipelines | [`eas-workflows`](references/eas-workflows/GUIDE.md) |
| Open the app on a simulator or device without the dev menu and the onboarding screens | [`launch-without-dev-menu.md`](references/expo-overview/references/launch-without-dev-menu.md) |

These upstream skills are not included: `expo-animation` (use `ui-craft`), `eas-simulator`, `eas-observe`, `eas-update-insights`, `eas-hosting`, `expo-dom`, `expo-web-to-native`, `expo-module`, `expo-brownfield`, and `expo-app-clip`. If a guide names one of them, tell the user that the Toolkit does not include it. Then use the Expo docs for the SDK of the project.
