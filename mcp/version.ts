import { readFileSync } from "node:fs"

/** This package's version, as the catalog's `writer.version` and the MCP server version. */
export const VERSION: string = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8")
).version
