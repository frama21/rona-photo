/**
 * The tab's side of the Claude Code bridge (design-system/foundations/Mcp.mdx). Loaded only when the user turns it on in
 * Settings > Claude Code; while it is off the app opens no connection. The tab connects to the local MCP server on
 * 127.0.0.1, says which project is open, and runs the calls the server sends, one at a time.
 */
import { useAppStore } from "@/app/stores"
import { APP_VERSION } from "@/app/config/app.config"
import { toast } from "@/shared/components/ui"
import { t } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helper"
import {
  MCP_ANOTHER_TAB_CODE,
  MCP_BRIDGE_PROTOCOL,
  MCP_MAX_MESSAGE_BYTES,
  MCP_MAX_QUEUED_CALLS,
  parseServerMessage,
  type McpCall,
  type McpErrorCode,
  type McpHello,
  type McpTabMessage
} from "@/shared/entities/mcp-bridge"
import { auditLog } from "./mcp-audit.service"
import { McpToolError } from "./mcp-tool-error.service"
import { toolFor } from "./mcp-tools.service"
import { RECONNECT_MIN_MS, RECONNECT_MAX_MS, CONNECTED_SETTLE_MS } from "./constants/mcp-client.constant"

let socket: WebSocket | null = null
let wantedPort: number | null = null
let retry: ReturnType<typeof setTimeout> | null = null
let settle: ReturnType<typeof setTimeout> | null = null
let delay = RECONNECT_MIN_MS
let unsubscribe: (() => void) | null = null
/** True once the user was told it connected (so a drop is announced once, a failed attempt never). */
let announced = false
const queue: McpCall[] = []
let draining = false

/**
 * Sends a message to the server when connected.
 * @param message - The message.
 */
function send(message: McpTabMessage): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
}

/**
 * Says which project is open (sent on connect and whenever a project opens or closes).
 */
function sendHello(): void {
  const c = useAppStore.getState().catalog
  const hello: McpHello = {
    type: "hello",
    protocol: MCP_BRIDGE_PROTOCOL,
    app: "rona-photo",
    version: APP_VERSION,
    project: c.projectId ? { id: c.projectId, name: c.projectName } : null
  }
  send(hello)
}

/**
 * Runs one call and sends its result; every call is written to the audit log.
 * @param call - The call from the server.
 */
async function runCall(call: McpCall): Promise<void> {
  let code: McpErrorCode = "FAILED"
  let message = ""
  try {
    const tool = toolFor(call.method)
    if (!tool) throw new McpToolError("INVALID", `Unknown method: ${call.method}`)
    const out = await tool(call.params, {
      progress: (progress, text) => send({ type: "progress", id: call.id, progress, message: text })
    })
    // Logged before answering, so the log is complete as soon as Claude sees the result.
    await auditLog({ tool: call.method, params: call.params, ok: true, text: out.summary })
    send({ type: "result", id: call.id, ok: true, data: { ...out.data, summary: out.summary } })
    return
  } catch (err) {
    message = errorMessage(err)
    if (err instanceof McpToolError) code = err.code
  }
  await auditLog({ tool: call.method, params: call.params, ok: false, text: `${code}: ${message}` })
  send({ type: "result", id: call.id, ok: false, error: { code, message } })
}

/** Runs the queued calls one after another. */
async function drain(): Promise<void> {
  if (draining) return
  draining = true
  try {
    for (let call = queue.shift(); call; call = queue.shift()) await runCall(call)
  } finally {
    draining = false
  }
}

/**
 * Handles a message from the server (untrusted: anything that is not a valid call is dropped).
 * @param ev - The WebSocket message.
 */
function onMessage(ev: MessageEvent): void {
  // Anything but a text frame within the limit is dropped before it is parsed.
  if (typeof ev.data !== "string" || ev.data.length > MCP_MAX_MESSAGE_BYTES) return
  let raw: unknown
  try {
    raw = JSON.parse(ev.data)
  } catch {
    return
  }
  const call = parseServerMessage(raw)
  if (!call) return
  if (queue.length >= MCP_MAX_QUEUED_CALLS) {
    send({
      type: "result",
      id: call.id,
      ok: false,
      error: { code: "BUSY", message: "Too many calls are waiting" }
    })
    return
  }
  queue.push(call)
  void drain()
}

/**
 * Plans the next connection attempt while the bridge is wanted.
 */
function scheduleRetry(): void {
  if (wantedPort === null || retry) return
  retry = setTimeout(() => {
    retry = null
    if (wantedPort !== null) open(wantedPort)
  }, delay)
  delay = Math.min(delay * 2, RECONNECT_MAX_MS)
}

/**
 * Opens the connection to the local MCP server.
 * @param port - The server's port on 127.0.0.1.
 */
function open(port: number): void {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`)
  socket = ws
  const status = useAppStore.getState().mcp.setStatus
  ws.onopen = () => {
    delay = RECONNECT_MIN_MS
    sendHello()
    // A second tab is closed by the server right after it connects: only a connection that stays is "connected".
    // ponytail: a fixed settle delay instead of a server handshake; the protocol has no ack message.
    settle = setTimeout(() => {
      settle = null
      status("connected")
      if (!announced) toast({ type: "info", title: t("mcp.connected-toast") })
      announced = true
    }, CONNECTED_SETTLE_MS)
  }
  ws.onmessage = onMessage
  ws.onclose = ev => {
    if (socket !== ws) return
    socket = null
    if (settle) clearTimeout(settle)
    settle = null
    queue.length = 0
    if (wantedPort === null) return
    if (ev.code === MCP_ANOTHER_TAB_CODE) status("another-tab")
    else {
      if (announced) toast({ type: "info", title: t("mcp.disconnected-toast") })
      announced = false
      status("waiting")
    }
    scheduleRetry()
  }
  ws.onerror = () => undefined // `onclose` follows and handles it
}

/**
 * Stops the connection and every retry.
 */
function close(): void {
  const ws = socket
  wantedPort = null
  socket = null
  if (retry) clearTimeout(retry)
  if (settle) clearTimeout(settle)
  retry = null
  settle = null
  queue.length = 0
  unsubscribe?.()
  unsubscribe = null
  const was = announced
  announced = false
  ws?.close()
  if (was) toast({ type: "info", title: t("mcp.disconnected-toast") })
  useAppStore.getState().mcp.setStatus("off")
}

/**
 * Brings the connection in line with the settings: off closes it, on connects to the port (reconnecting when the port
 * changed).
 * @param enabled - Whether Claude Code may connect.
 * @param port - The server's port.
 */
export function syncBridge(enabled: boolean, port: number): void {
  if (!enabled) {
    if (wantedPort !== null || socket) close()
    return
  }
  if (wantedPort === port && (socket || retry)) return
  const wasWanted = wantedPort !== null
  if (wasWanted) {
    const ws = socket
    socket = null
    if (retry) clearTimeout(retry)
    retry = null
    ws?.close()
  }
  wantedPort = port
  delay = RECONNECT_MIN_MS
  useAppStore.getState().mcp.setStatus("waiting")
  open(port)
  unsubscribe ??= useAppStore.subscribe((s, prev) => {
    if (s.catalog.projectId !== prev.catalog.projectId || s.catalog.projectName !== prev.catalog.projectName)
      sendHello()
  })
}
