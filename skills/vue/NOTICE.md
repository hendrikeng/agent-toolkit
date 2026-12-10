# Attribution

Vendored from [`vuejs-ai/skills`](https://github.com/vuejs-ai/skills), path `skills/vue-best-practices`, at revision `198f0cd8f7f9c0a3d9b566ccc16de6677519ee78`.
The last upstream commit that changed the skill is `813b79c` (version 19.1.0).
Vendored on 2026-12-10.

## License

MIT. The copyright line is "Copyright (c) 2025 hyf0, SerKo <https://github.com/serkodev>". `LICENSE` in this directory is the upstream `LICENSE` file without changes.

## Previous source

Before 2026-12-10, this skill came from [`antfu/skills`](https://github.com/antfu/skills), skill `vue`, at revision `d524ed287eef22757297827ce42e3cad88abd20c`.
That skill restated the Vue 3.5 API from the Vue documentation. It said "Always use Composition API with `<script setup>`", and it had no guard for Vue 2 projects.
The new source gives workflow rules instead of an API copy, and the Toolkit guard below keeps Vue 2 projects on their own patterns.

## Files

- Copied: `SKILL.md`, the 22 files in `references/`, and `LICENSE`.
- Not copied: the other skills in the repository, `AGENTS.md`, `CLAUDE.md`, and `README.md`.

## Local changes

- `SKILL.md`: The name is `vue` (upstream: `vue-best-practices`), so that the installer and the other Toolkit documents stay valid. The description is new. It drops the upstream all-caps order to use the skill for every Vue task.
- `SKILL.md`: A Toolkit guard at the top tells the agent to read the installed `vue` version first. In Vue 2 projects (wfw and porta-mundi use Vue 2.6), the agent uses the Options API and the existing project patterns, never `<script setup>`. The agent does not migrate Vue 2 to Vue 3 unless the task is that migration.
- `SKILL.md`: The default stack applies to new Vue 3 code.
- `SKILL.md`: Section 1.1 required the four core references for every Vue task. Now they are required only for non-trivial component or state work. A small local fix reads only the reference for the code that changes. Sections 2 and 5 match this change.
- `references/reactivity.md`: The upstream rule "Always use `shallowRef()` instead of `ref()` for primitive values" is now guidance. New code can use `shallowRef()`, but the agent follows the surrounding code and does not rewrite existing `ref()` calls only for this reason.
