import { act, renderHook } from "@testing-library/react"
import { describe, expect, it } from "bun:test"
import { readFileSync } from "node:fs"
import { createStore } from "zustand/vanilla"
import { persist } from "zustand/middleware"
import { useShallow } from "zustand/react/shallow"
import { bindStore } from "@/shared/helpers"

describe("bindStore", () => {
  const make = () => bindStore(createStore<{ a: number; b: number }>()(() => ({ a: 1, b: 2 })))

  it("is the hook and the store's API at once, and setState re-renders", () => {
    const useX = make()
    const { result } = renderHook(() => [useX(s => s.a), useX().b])
    act(() => useX.setState({ a: 10, b: 20 }))
    expect(result.current).toEqual([10, 20])
    expect(useX.getState().a).toBe(10)
    act(() => useX.setState(useX.getInitialState(), true))
    expect(result.current).toEqual([1, 2])
  })

  it("keeps a useShallow selection stable across unrelated changes", () => {
    const useX = make()
    const { result } = renderHook(() => useX(useShallow(s => [s.a])))
    const first = result.current
    act(() => useX.setState({ b: 3 }))
    expect(result.current).toBe(first)
  })

  it("carries the persist API, already hydrated from storage", () => {
    localStorage.setItem("bind-store-test", JSON.stringify({ state: { a: 7 }, version: 0 }))
    const useX = bindStore(createStore<{ a: number }>()(persist(() => ({ a: 1 }), { name: "bind-store-test" })))
    expect(useX.persist.hasHydrated()).toBe(true)
    expect(useX.getState().a).toBe(7)
    localStorage.removeItem("bind-store-test")
  })
})

describe("store files", () => {
  const sources = Object.fromEntries(
    [...new Bun.Glob("src/**/stores/**/*.ts").scanSync()].map(file => [`/${file}`, readFileSync(file, "utf8")])
  )

  it("reach React only through bindStore", () => {
    const direct = Object.entries(sources)
      .filter(
        ([file, text]) => !file.includes("/tests/") && /from "(react|zustand|zustand\/react[^"]*)"/.test(text)
      )
      .map(([file]) => file)
    expect(Object.keys(sources).length).toBeGreaterThan(20)
    expect(direct).toEqual([])
  })
})
