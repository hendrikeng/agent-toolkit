---
name: fastapi
description: FastAPI best practices and conventions. Use when working with FastAPI APIs, Pydantic models, dependencies, streaming responses including Server-Sent Events (SSE), and serving frontend apps. Keeps FastAPI code clean and up to date with the latest features and patterns.
---

# FastAPI

Follow the repository's supported Python, FastAPI, and Pydantic versions and its existing conventions. Do not add or replace a tool or library only because this skill mentions it.

## Compatibility first

Find the pinned FastAPI version before you use a pattern below. Do not upgrade FastAPI only to use a newer pattern. In an older version, keep the pattern of the project or the fallback from this table:

| Feature | First version | Fallback |
| --- | --- | --- |
| `max_body_size` | 0.164.0 | The existing limits of the project |
| `form_limits` | 0.165.0 | The existing limits of the project |
| `Depends(..., scope="lifespan")` | 0.166.0 | The existing lifespan handler |
| An `Annotated` alias in `dependencies=` | 0.167.0 | `dependencies=[Depends(...)]` |
| A context manager function in `Depends()` | 0.168.0 | A plain generator dependency |

These features are also recent. Make sure that the installed version has them: `app.frontend()`, `router.frontend()`, `fastapi.sse`, `yield` directly in a path operation, native OpenTelemetry, `Depends(max_concurrency=...)`, and multiple or optional parameter models. The fallbacks are `StaticFiles`, an explicit `StreamingResponse`, and the existing integration of the project.

For a new project, install `fastapi[standard]`. In an existing project, keep its dependencies.

Read the [upgrade guide](references/upgrading.md) only when the user asks for an upgrade or a migration. Its library changes (HTTPX2, PyJWT, `pwdlib`, the FastAPI CLI) are proposals. Change only what the user asked for.

## Path operations and dependencies

* Declare parameters with `typing.Annotated`. Put validation and aliases inside the marker and the Python default on the parameter, as in `q: Annotated[str | None, Query(min_length=1)] = None`. A required parameter or model field needs no `...` default. Use annotated types directly for constrained lists and other values that would otherwise need a `RootModel` wrapper. See [Pydantic models](references/pydantic.md).
* Group related query parameters, headers, cookies, or form fields in Pydantic models. Multiple models and optional groups can share a request. See [parameter models](references/parameter-models.md) for field names, extra fields, and form unions.
* In a new project, prefer a module-level `app = FastAPI()` with FastAPI dependencies over an app factory such as `create_app()`. Keep an existing factory.
* Put shared logic and resource acquisition in dependencies. Define a reusable alias such as `CurrentUserDep = Annotated[User, Depends(get_current_user)]`. Use `user: CurrentUserDep` to receive its value or `dependencies=[CurrentUserDep]` to run it without receiving the value. For resources shared across requests, use `scope="lifespan"`. See [dependencies](references/dependencies.md) for cleanup, scopes, class dependencies, and concurrency limits.
* Use regular `def` for path operations and dependencies that call blocking code or when unsure. FastAPI runs them in a thread pool. Use `async def` for nonblocking code that awaits async calls.
* Give each HTTP operation its own function. Declare shared prefixes, tags, and dependencies on the `APIRouter`. See [path operations and routing](references/path-operations.md).

## Responses and frontends

* Declare the return type so FastAPI can validate, filter, document, and serialize the response. Use `response_model` when the public schema differs from the returned type. Pydantic handles serialization in Rust, and the `ORJSONResponse` and `UJSONResponse` shortcuts are deprecated. See [responses](references/responses.md).
* Yield typed items for JSON Lines, set `response_class=EventSourceResponse` for Server-Sent Events (SSE), and set `response_class=StreamingResponse` for bytes. See [streaming](references/streaming.md).
* Serve a built frontend with `app.frontend("/", directory="dist")` or `router.frontend()` for a router prefix. Regular API routes take priority over frontend files and client-side fallbacks. See [serving frontends](https://fastapi.tiangolo.com/tutorial/frontend/).
* Reuse the project's generated API client and generation setup. When adding a client, prefer generating it from OpenAPI. Regenerate it when the schema changes and make client edits in the generation inputs. See [generating SDKs](https://fastapi.tiangolo.com/advanced/generate-clients/).

## Configuration and tooling

Declare the app's import string in `pyproject.toml`.

```toml
[tool.fastapi]
entrypoint = "my_app.main:app"
```

From that directory, use `fastapi dev` for local development with reload and `fastapi run` for production.

* Use `max_body_size` on the app, router, or operation for the total incoming bytes, including files and multipart overhead. The most specific configured limit wins. `None` inherits and `0` permits only an empty body. Middleware reading before routing uses the app limit. Use `form_limits` for field and file counts and for individual text field sizes. See [request body limits](https://fastapi.tiangolo.com/advanced/request-body-limits/).
* Use FastAPI's native OpenTelemetry traces, metrics, and logs with existing providers. If the user wants FastAPI to configure exporters, install `fastapi[standard]`, set `FASTAPI_OTEL_AUTO_CONFIGURE=true`, and configure `OTEL_SERVICE_NAME` and `OTEL_EXPORTER_OTLP_ENDPOINT`. See [OpenTelemetry](https://fastapi.tiangolo.com/advanced/opentelemetry/) for headers, providers, and signal selection.
* For project tooling, SQL databases, outbound HTTP, or mixing blocking and async code, see [uv, Ruff, ty, SQLModel, HTTPX2, and Asyncer](references/other-tools.md).
