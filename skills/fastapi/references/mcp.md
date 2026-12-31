# MCP servers

`app.mcp()` needs FastAPI 0.169.0 or later and the `mcp` extra, for example `fastapi[standard,mcp]`.

`app.mcp()` creates a FastMCP server at `/mcp` that uses stateless Streamable HTTP. Use `app.mcp("/assistant")` for a custom path. FastAPI handles the lifespan of the server.

By default, anyone who can reach the server can call its tools. To protect the server, pass a FastMCP authentication provider with `app.mcp(auth=...)`. Even global FastAPI authentication dependencies do not apply to MCP tools.

Use `fastmcp.dependencies.Depends` for tool dependencies. If a parameter has only the `Depends()` of FastAPI, FastMCP can expose it as a tool argument that the client controls. To [share a dependency function](https://fastapi.tiangolo.com/tutorial/mcp/#use-the-same-dependency-function), include both `Depends()` markers in `Annotated`.

For a public deployment, set `FASTAPI_PUBLIC_URL` to the public URL of the app.
