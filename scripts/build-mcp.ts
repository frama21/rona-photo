// Packs the MCP server as the file `dist/mcp` (an npm tarball, no extension) for `npx -y <origin>/mcp` (Settings > MCP): one bundled JS file
// `server.mjs` (mcp/main.ts with the src/ helpers, the MCP SDK, zod and ws inlined, so nothing is installed; it starts when
// imported), the shared `launcher.mjs` (the `bin`: re-downloads /mcp each start, so npx's per-spec cache never goes
// stale) and a package.json.
// Node refuses to type-strip inside node_modules, hence real JS. Run after `vite build`. The service worker never precaches it (not a listed extension).
import { build } from "vite"
import { execFileSync } from "node:child_process"
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

const root = resolve(import.meta.dirname, "..")
const { version } = JSON.parse(readFileSync(`${root}/package.json`, "utf8")) as { version: string }
const stage = `${root}/node_modules/.tmp/mcp-pack`
rmSync(stage, { recursive: true, force: true })
mkdirSync(`${stage}/package`, { recursive: true })

await build({
  root,
  configFile: false,
  logLevel: "warn",
  publicDir: false,
  define: { __MCP_VERSION__: JSON.stringify(version) },
  resolve: { alias: [{ find: /^@\//, replacement: `${root}/src/` }] },
  ssr: { noExternal: true, target: "node" },
  build: {
    ssr: `${root}/mcp/main.ts`,
    outDir: `${stage}/package`,
    emptyOutDir: false,
    minify: true,
    target: "node24",
    rollupOptions: {
      output: {
        format: "esm",
        entryFileNames: "server.mjs",
        banner: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);'
      }
    }
  }
})

writeFileSync(
  `${stage}/package/package.json`,
  JSON.stringify(
    { name: "rona-mcp", version, type: "module", bin: { "rona-mcp": "launcher.mjs" }, engines: { node: ">=24" } },
    null,
    2
  )
)
copyFileSync(`${root}/design-system/lib/mcp-launcher.mjs`, `${stage}/package/launcher.mjs`)
rmSync(`${root}/dist/mcp`, { recursive: true, force: true })
execFileSync("tar", ["-czf", `${root}/dist/mcp`, "-C", stage, "package"]) // NOSONAR: dev/CI script, tar resolved from PATH
rmSync(stage, { recursive: true, force: true })
console.log(`dist/mcp (rona-mcp ${version})`)
