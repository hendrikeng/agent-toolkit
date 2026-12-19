# Attribution

Vendored from [`fastapi/fastapi`](https://github.com/fastapi/fastapi), official
skill `fastapi`, at revision `a11076c7e22a1d756f3641e7e4a8d8b4b886b229`.
Earlier pins were `0124309edd2a59c8413716739e267c4f4e6e2d14`,
`913c68062c8990ea2c00d856d81b7e2383485155`, and
`91a970723a78d4d7fc0ec91f67a143c5eb61a616`.

The upstream project and skill are MIT licensed. See `LICENSE.md` in this
directory.

Local changes:

- Compatibility guidance was added. The skill follows each repository's pinned
  versions, and it does not add optional tools without a task-driven need.
  The Request Body Limits section names the first FastAPI version for
  `max_body_size`, `form_limits`, and the `lifespan` dependency scope.
  The Dependency Injection section and the references name 0.167.0 for an
  `Annotated` alias in `dependencies=` and 0.168.0 for context manager
  dependencies, with the fallback for older versions.
- The FastAPI Cloud deployment section and `references/fastapi-cloud.md` are not
  copied. They recommend a hosted service, a deploy command, and plugin
  installation. Deployment needs explicit user authorization in the Toolkit.
