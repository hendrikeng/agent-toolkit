# Attribution

Vendored from [`fastapi/fastapi`](https://github.com/fastapi/fastapi), official
skill `fastapi`, at revision `c17677c7fc1313d45349d60ac2bb9c6b269d0186`.
Earlier pins were `df8fb40fe519ee7af37c7cec6bb3d0638106111e`,
`a11076c7e22a1d756f3641e7e4a8d8b4b886b229`,
`0124309edd2a59c8413716739e267c4f4e6e2d14`,
`913c68062c8990ea2c00d856d81b7e2383485155`, and
`91a970723a78d4d7fc0ec91f67a143c5eb61a616`.

The upstream project and skill are MIT licensed. See `LICENSE.md` in this
directory.

Local changes:

- Compatibility guidance was added. The skill follows each repository's pinned
  versions, and it does not add optional tools without a task-driven need.
  The section "Compatibility first" in `SKILL.md` names the first FastAPI
  version and the fallback for each recent feature. Five reference files
  (`dependencies.md`, `parameter-models.md`, `path-operations.md`,
  `responses.md`, `streaming.md`) give the version next to the pattern.
- The description adds SSE, the trigger "Use for FastAPI work", and the version
  rule to the upstream text.
- `fastapi[standard]`, the FastAPI CLI, the module-level `app`, and HTTPX2 apply to new projects.
  An existing project keeps its dependencies, its app factory, and its HTTP
  client. `references/other-tools.md` starts with the same rule.
- `references/upgrading.md` is an upstream copy. The agent reads it only when
  the user asks for an upgrade or a migration.
- `references/mcp.md` adds the first FastAPI version and the warning that the
  server is open by default. It omits the note about FastAPI Cloud.
- The FastAPI Cloud deployment section and `references/fastapi-cloud.md` are not
  copied. They recommend a hosted service, a deploy command, and plugin
  installation. Deployment needs explicit user authorization in the Toolkit.
