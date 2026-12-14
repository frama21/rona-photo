// The server's view of the contract: the same parsers the tab uses (one source, src/shared/entities/mcp-bridge), so the
// two sides cannot disagree about what a message is.
export { parseServerMessage, parseTabMessage } from "../src/shared/entities/mcp-bridge/index.ts"
