// @vitest-environment node
// The bridge contract lives in the design system; both sides must pass its fixtures, and the constants must not drift.
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import * as ds from "../../design-system/lib/mcp-bridge"
import {
  MCP_BRIDGE_ORIGINS,
  MCP_BRIDGE_PORTS,
  MCP_BRIDGE_PROTOCOL,
  MCP_CALL_TIMEOUT_MS,
  MCP_ERROR_CODES,
  parseServerMessage,
  parseTabMessage
} from "../../src/shared/entities/mcp-bridge/index"
import { parseServerMessage as serverSide, parseTabMessage as tabSide } from "../bridge-contract"

const DIR = resolve(process.cwd(), "design-system/lib/mcp-bridge-fixtures")
const read = (file: string) => readFileSync(resolve(DIR, file), "utf8")
const CASES: Array<{ file: string; side: "tab" | "server"; expect: "valid" | "invalid"; why: string }> =
  JSON.parse(read("cases.json"))

describe("MCP bridge contract (design-system/lib/mcp-bridge-fixtures)", () => {
  it("lists the cases", () => expect(CASES.length).toBeGreaterThan(0))
  for (const c of CASES) {
    for (const [name, tab, server] of [
      ["tab side (src)", parseTabMessage, parseServerMessage],
      ["server side (mcp)", tabSide, serverSide]
    ] as const) {
      it(`${name} ${c.file}: ${c.expect}`, () => {
        const parse = c.side === "tab" ? tab : server
        const out = parse(JSON.parse(read(c.file)))
        expect(out !== null).toBe(c.expect === "valid")
      })
    }
  }

  it("never throws on junk", () => {
    for (const v of [null, 1, "x", [], {}, { type: "call" }, { type: "result" }, { type: "hello", project: 5 }]) {
      expect(() => parseTabMessage(v)).not.toThrow()
      expect(() => parseServerMessage(v)).not.toThrow()
    }
  })

  it("matches the design system's constants", () => {
    expect(MCP_BRIDGE_PORTS).toEqual(ds.MCP_BRIDGE_PORTS)
    expect(MCP_BRIDGE_ORIGINS).toEqual(ds.MCP_BRIDGE_ORIGINS)
    expect(MCP_BRIDGE_PROTOCOL).toBe(ds.MCP_BRIDGE_PROTOCOL)
    expect(MCP_CALL_TIMEOUT_MS).toBe(ds.MCP_CALL_TIMEOUT_MS)
    expect([...MCP_ERROR_CODES]).toEqual([...ds.MCP_ERROR_CODES])
  })
})
