import { MCP_APPS, MCP_ERROR_CODES } from "../constants"
import type { McpCall, McpHello, McpProgress, McpResult, McpServerMessage, McpTabMessage } from "../types"

/**
 * Whether a value is a plain object.
 * @param v - Any value.
 * @returns True for a non-null, non-array object.
 */
export const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)

/**
 * Whether a value is a string.
 * @param v - Any value.
 * @returns True for a string.
 */
const isStr = (v: unknown): v is string => typeof v === "string"

/**
 * Checks the `hello` a tab sends first.
 * @param v - The message (an object with `type: "hello"`).
 * @returns The valid message, or null.
 */
function parseHello(v: Record<string, unknown>): McpHello | null {
  const p = v.project
  const projectOk = p === null || (isObj(p) && isStr(p.id) && isStr(p.name))
  return typeof v.protocol === "number" && MCP_APPS.includes(v.app as never) && isStr(v.version) && projectOk
    ? (v as unknown as McpHello)
    : null
}

/**
 * Checks the `result` of a call.
 * @param v - The message (an object with `type: "result"`).
 * @returns The valid message, or null.
 */
function parseResult(v: Record<string, unknown>): McpResult | null {
  if (!isStr(v.id) || typeof v.ok !== "boolean") return null
  if (v.ok) return "data" in v ? (v as unknown as McpResult) : null
  const e = v.error
  return isObj(e) && MCP_ERROR_CODES.includes(e.code as never) && isStr(e.message)
    ? (v as unknown as McpResult)
    : null
}

/**
 * Checks a `progress` report of a running call.
 * @param v - The message (an object with `type: "progress"`).
 * @returns The valid message, or null.
 */
function parseProgress(v: Record<string, unknown>): McpProgress | null {
  return isStr(v.id) &&
    typeof v.progress === "number" &&
    v.progress >= 0 &&
    v.progress <= 1 &&
    (v.message === undefined || isStr(v.message))
    ? (v as unknown as McpProgress)
    : null
}

/**
 * Checks a message from the tab. Messages from outside the process are untrusted: a wrong shape is null, never a throw.
 * @param v - The result of `JSON.parse` on a WebSocket message.
 * @returns The valid message, or null.
 */
export function parseTabMessage(v: unknown): McpTabMessage | null {
  if (!isObj(v)) return null
  if (v.type === "hello") return parseHello(v)
  if (v.type === "result") return parseResult(v)
  if (v.type === "progress") return parseProgress(v)
  return null
}

/**
 * Checks a message from the server (the tab's side).
 * @param v - The result of `JSON.parse` on a WebSocket message.
 * @returns The valid call, or null.
 */
export function parseServerMessage(v: unknown): McpServerMessage | null {
  return isObj(v) &&
    v.type === "call" &&
    isStr(v.id) &&
    isStr(v.method) &&
    /^[a-z][a-z0-9_]*$/.test(v.method) &&
    isObj(v.params)
    ? (v as unknown as McpCall)
    : null
}
