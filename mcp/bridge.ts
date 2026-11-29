// The WebSocket side of the bridge: listens on 127.0.0.1 only, accepts one tab from an allowed Origin, sends it one call
// at a time and waits for the result (design-system/foundations/Mcp.mdx).
import { WebSocketServer, type WebSocket } from "ws"
import {
  MCP_ANOTHER_TAB_CODE,
  MCP_ANOTHER_TAB_REASON,
  MCP_BRIDGE_ORIGINS,
  MCP_BRIDGE_PROTOCOL,
  MCP_MAX_MESSAGE_BYTES,
  MCP_CALL_TIMEOUT_MS,
  parseTabMessage,
  type McpErrorCode,
  type McpHello
} from "../src/shared/entities/mcp-bridge/index.ts"

/** A failure the tools report to the caller as `{code, message}`. */
export class BridgeError extends Error {
  code: McpErrorCode

  constructor(code: McpErrorCode, message: string) {
    super(message)
    this.name = "BridgeError"
    this.code = code
  }
}

export interface BridgeOptions {
  port: number
  /** Extra origins (`RONA_MCP_ORIGINS`), added to the built-in list. */
  extraOrigins?: readonly string[]
  /** Call timeout; progress resets it. */
  timeoutMs?: number
  log?: (line: string) => void
}

export interface Bridge {
  /** The tab's last `hello`, or null with no tab. */
  hello(): McpHello | null
  /** The port actually listened on (when `port` was 0). */
  port(): number
  call(
    method: string,
    params: Record<string, unknown>,
    onProgress?: (p: number, message?: string) => void
  ): Promise<unknown>
  close(): Promise<void>
  /** Resolves once listening, rejects when the port is taken. */
  ready: Promise<void>
}

interface Pending {
  resolve: (data: unknown) => void
  reject: (err: BridgeError) => void
  timer: ReturnType<typeof setTimeout>
  onProgress?: (p: number, message?: string) => void
  /** Restarts the timeout. */
  touch: () => void
}

/**
 * Starts the bridge server.
 * @param opts - Port, origins and timeouts.
 * @returns The bridge.
 */
export function startBridge(opts: BridgeOptions): Bridge {
  const origins = new Set([...MCP_BRIDGE_ORIGINS["rona-photo"], ...(opts.extraOrigins ?? [])])
  const timeoutMs = opts.timeoutMs ?? MCP_CALL_TIMEOUT_MS
  const log = opts.log ?? (() => undefined)
  let tab: WebSocket | null = null
  let hello: McpHello | null = null
  const pending = new Map<string, Pending>()
  let chain: Promise<unknown> = Promise.resolve()

  const wss = new WebSocketServer({
    host: "127.0.0.1",
    port: opts.port,
    // A page of any other site may try to reach a local port: only the app's own origins get in.
    verifyClient: ({ origin }: { origin: string }) => origins.has(origin),
    maxPayload: MCP_MAX_MESSAGE_BYTES
  })
  const ready = new Promise<void>((resolve, reject) => {
    wss.once("listening", () => resolve())
    wss.once("error", reject)
  })
  ready.catch(() => undefined)

  /** Fails every waiting call (the tab went away). */
  const failAll = (code: McpErrorCode, message: string): void => {
    for (const [id, p] of pending) {
      clearTimeout(p.timer)
      pending.delete(id)
      p.reject(new BridgeError(code, message))
    }
  }

  wss.on("connection", ws => {
    if (tab) {
      ws.close(MCP_ANOTHER_TAB_CODE, MCP_ANOTHER_TAB_REASON)
      return
    }
    tab = ws
    log("tab connected")
    ws.on("message", raw => {
      let msg
      try {
        msg = parseTabMessage(JSON.parse(String(raw)))
      } catch {
        return
      }
      if (!msg) return
      if (msg.type === "hello") {
        if (msg.protocol !== MCP_BRIDGE_PROTOCOL) ws.close(1002, "Unsupported protocol version")
        else {
          hello = msg
          log(`hello: project ${msg.project?.name ?? "(none)"}`)
        }
      } else if (msg.type === "progress") {
        const p = pending.get(msg.id)
        if (p) {
          p.touch()
          p.onProgress?.(msg.progress, msg.message)
        }
      } else {
        const p = pending.get(msg.id)
        if (!p) return
        clearTimeout(p.timer)
        pending.delete(msg.id)
        if (msg.ok) p.resolve(msg.data)
        else p.reject(new BridgeError(msg.error.code, msg.error.message))
      }
    })
    ws.on("close", () => {
      if (tab !== ws) return
      tab = null
      hello = null
      log("tab disconnected")
      failAll("NO_TAB", "The RONA tab disconnected")
    })
  })

  const send = (
    method: string,
    params: Record<string, unknown>,
    onProgress?: Pending["onProgress"]
  ): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const ws = tab
      if (!ws)
        return reject(new BridgeError("NO_TAB", "Open RONA, open the project, and turn on Settings > Claude Code"))
      const id = crypto.randomUUID()
      const fire = (): void => {
        pending.delete(id)
        reject(new BridgeError("FAILED", `RONA did not answer ${method} in time`))
      }
      const entry: Pending = {
        resolve,
        reject,
        onProgress,
        timer: setTimeout(fire, timeoutMs),
        touch: () => {
          clearTimeout(entry.timer)
          entry.timer = setTimeout(fire, timeoutMs)
        }
      }
      pending.set(id, entry)
      ws.send(JSON.stringify({ type: "call", id, method, params }))
    })

  return {
    hello: () => hello,
    port: () => (wss.address() as { port: number }).port,
    ready,
    call: (method, params, onProgress) => {
      // One call at a time per tab: the next waits for the last (its failure does not block it).
      const run = chain.then(
        () => send(method, params, onProgress),
        () => send(method, params, onProgress)
      )
      chain = run.catch(() => undefined)
      return run
    },
    close: () =>
      new Promise(resolve => {
        failAll("NO_TAB", "The MCP server is shutting down")
        for (const c of wss.clients) c.terminate()
        wss.close(() => resolve())
      })
  }
}
