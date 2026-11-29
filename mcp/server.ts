// RONA MCP server entry (stdio). Registered in Claude Code as: { "command": "node", "args": ["rona-photo/mcp/server.ts"] }.
// The hook that lets Node load the shared src/ helpers is registered first, then the real server is imported.
import { register } from "node:module"

register("./resolve-hook.ts", import.meta.url)
await import("./main.ts")
