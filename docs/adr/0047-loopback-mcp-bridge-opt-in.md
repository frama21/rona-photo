# ADR-0047 — Loopback MCP bridge to Claude Code (opt-in) as the one exception to zero egress

**Status:** Accepted · 2026-11-29 (SRS-NFR-011 and the zero-egress principle of Security §2 stay; this is the single
documented exception, scoped to `127.0.0.1`).

**Context.** Claude Code (and other MCP clients) should be able to cull, mark, edit and export in RONA. The contract is in
`design-system/foundations/Mcp.mdx`: a local MCP server (`mcp/server.ts`, Node, stdio) and the open tab talk over a
WebSocket on the loopback interface. A browser tab cannot be reached any other way, and the server must never hold the
browser's folder permission, so file writes and exports run in the tab.

A WebSocket to `ws://127.0.0.1:41173` is not "same origin", so with `connect-src 'self'` the tab could not open it. The
zero-egress test (TC-143) fails on any request that is not a same-origin static asset.

**Decision.**

1. **Opt-in, off by default.** Settings > Claude Code, stored per origin (`mcp.enabled`). While it is off the bridge code is
   not even loaded (`mcp-start.service.ts` imports it on the first "on"), no socket is opened, and the zero-egress e2e
   passes with the bridge off, unchanged.
2. **CSP.** Production `connect-src` becomes `'self' ws://127.0.0.1:41173 ws://localhost:41173`, nothing else: no wildcard
   port, no remote host. The tab's port setting only matters in development (no CSP there); a production build can only
   reach the default port. `tests/csp-snapshot.test.ts` locks the exact value.
3. **Nothing leaves the device.** The peer is a process on the same computer that the user started and registered in
   Claude Code. The server listens on `127.0.0.1` only, accepts one tab, and only from the app's own origins (the
   production domain and the dev ports, `MCP_BRIDGE_ORIGINS`; `RONA_MCP_ORIGINS` adds more for tests). Any other
   `Origin`, or none, is refused at the handshake. A second tab is closed with code 4001.
4. **Untrusted input.** Messages are parsed by `parseTabMessage` / `parseServerMessage` (never throw), tool parameters are
   checked again in the tab before any store action (`parseSetMarks`, `parseExport`, `checkSettingsPatch`, ...), settings
   are clamped with `clampEditSettings`, and paths cannot leave the project folder.
5. **Human in the loop.** Destructive actions (reset edits, replacing an existing export file) are confirmed through MCP
   elicitation before the server sends the call. A client that cannot ask, declines or cancels gets `DENIED`; there is no
   parameter that skips it. Every call is logged to `.rona-mcp-log.jsonl` in the project folder (1,000 lines).
6. **Without a tab** the server only reads a project folder (`project_path`) and writes marks to the shared catalog under
   the catalog's own write rules (re-read, three-way merge, `revision + 1`, `.bak`, validation before the write).

**Consequences.** `connect-src` is no longer a single token; the CSP snapshot test and Security.md §6.1 say why. The
zero-egress e2e keeps proving that, with the bridge off, there is no request at all (the new e2e proves a socket exists
only after the switch). Chrome may ask once for "Local Network Access" when the production site first connects to
localhost. `ws`, `zod` and `@modelcontextprotocol/sdk` are dependencies of `mcp/` only (never imported from `src/`, so they
are not in the app bundle). A separately registered MCP server is the one place where an AI client can change a project;
its reach is limited by the checks above and by the app's own undo.
