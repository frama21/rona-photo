// RONA MCP server entry (stdio). Any MCP client (AI agent) can register it, e.g. in the `mcpServers` format:
// { "command": "node", "args": ["rona-photo/mcp/server.ts"] }, or `npx -y <RONA address>/mcp` without the repo.
// The hook that lets Node load the shared src/ helpers is registered first, then the real server is imported.
import { registerHooks } from "node:module"
import { resolve } from "./resolve-hook.ts"

registerHooks({ resolve })
await import("./main.ts")
