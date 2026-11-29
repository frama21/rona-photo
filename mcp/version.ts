import { readFileSync } from "node:fs"

/** Set by `scripts/build-mcp.ts` in the packed server, where there is no package.json next to the file. */
declare const __MCP_VERSION__: string | undefined

/** This package's version, as the catalog's `writer.version` and the MCP server version. */
export const VERSION: string =
  typeof __MCP_VERSION__ === "string"
    ? __MCP_VERSION__
    : JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version
