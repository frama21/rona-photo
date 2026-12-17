/** Settings picks its desktop or phone layout from the pointer; a server render has no pointer to ask. */
import { afterEach, describe, expect, it } from "bun:test"
import { cleanup, renderHook } from "@testing-library/react"
import { renderToString } from "react-dom/server"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { useFinePointer } from "../../../hooks/useFinePointer"

afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

const matchMedia = (matches: boolean) => (query: string) => ({
  matches,
  media: query,
  addEventListener: () => undefined,
  removeEventListener: () => undefined
})

describe("useFinePointer", () => {
  it("follows the pointer media query in the browser", () => {
    stubGlobal("matchMedia", matchMedia(false))
    expect(renderHook(() => useFinePointer()).result.current).toBe(false)
    cleanup()
    stubGlobal("matchMedia", matchMedia(true))
    expect(renderHook(() => useFinePointer()).result.current).toBe(true)
  })

  it("renders the desktop layout when there is no browser to ask (server render)", () => {
    stubGlobal("matchMedia", matchMedia(false))
    function Probe() {
      return <span>{String(useFinePointer())}</span>
    }
    expect(renderToString(<Probe />)).toContain("true")
  })
})
