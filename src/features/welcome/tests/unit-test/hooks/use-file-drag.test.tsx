/** Files dragged over the window light up the drop target and are handed on when dropped; other drags are ignored. */
import { describe, expect, it, vi } from "bun:test"
import { act, renderHook } from "@testing-library/react"
import { useFileDrag } from "../../../hooks"

type Drop = Parameters<Parameters<typeof useFileDrag>[0]>

/** A drag event of the given type; `types` are what the dragged data holds, `items` what a drop reads. */
const drag = (type: string, types: string[], items: unknown[] = []) => {
  const event = new Event(type, { cancelable: true })
  Object.defineProperty(event, "dataTransfer", { value: { types, items } })
  act(() => void window.dispatchEvent(event))
  return event
}
const FILES = ["Files"]

describe("useFileDrag", () => {
  it("is on while files are dragged over the window and off when they leave", () => {
    const { result } = renderHook(() => useFileDrag(vi.fn()))
    expect(result.current).toBe(false)
    drag("dragenter", FILES)
    expect(result.current).toBe(true)
    drag("dragleave", FILES)
    expect(result.current).toBe(false)
  })

  it("stays on until the pointer left every element it entered", () => {
    const onDrop = vi.fn() // a stable callback: a new one re-subscribes and resets the count
    const { result } = renderHook(() => useFileDrag(onDrop))
    drag("dragenter", FILES)
    drag("dragenter", FILES)
    drag("dragleave", FILES)
    expect(result.current).toBe(true)
    drag("dragleave", FILES)
    expect(result.current).toBe(false)
    drag("dragleave", FILES) // an extra leave never counts below zero
    drag("dragenter", FILES)
    expect(result.current).toBe(true)
  })

  it("ignores drags that do not carry files (text, a link)", () => {
    const onDrop = vi.fn()
    const { result } = renderHook(() => useFileDrag(onDrop))
    drag("dragenter", ["text/plain"])
    expect(result.current).toBe(false)
    expect(drag("dragover", ["text/plain"]).defaultPrevented).toBe(false)
    drag("dragleave", ["text/plain"])
    expect(drag("drop", ["text/plain"]).defaultPrevented).toBe(false)
    expect(onDrop).not.toHaveBeenCalled()
  })

  it("allows the drop while files are over the window", () => {
    renderHook(() => useFileDrag(vi.fn()))
    expect(drag("dragover", FILES).defaultPrevented).toBe(true)
  })

  it("hands the dropped entries and their handles to the callback, and switches off", async () => {
    const onDrop = vi.fn<(...args: Drop) => void>()
    const file = new File(["x"], "a.jpg")
    const handle = { kind: "file", name: "a.jpg" } as unknown as FileSystemHandle
    const items = [
      {
        kind: "file",
        webkitGetAsEntry: () => null,
        getAsFile: () => file,
        getAsFileSystemHandle: async () => handle
      }
    ]
    const { result } = renderHook(() => useFileDrag(onDrop))
    drag("dragenter", FILES)
    const event = drag("drop", FILES, items)
    expect(event.defaultPrevented).toBe(true)
    expect(result.current).toBe(false)
    expect(onDrop).toHaveBeenCalledTimes(1)
    const [entries, handles] = onDrop.mock.calls[0]!
    expect(entries).toEqual([file])
    expect(await Promise.all(handles)).toEqual([handle])
  })

  it("starts counting from zero after a drop", () => {
    const onDrop = vi.fn()
    const { result } = renderHook(() => useFileDrag(onDrop))
    drag("dragenter", FILES)
    drag("dragenter", FILES)
    drag("drop", FILES)
    drag("dragenter", FILES)
    drag("dragleave", FILES)
    expect(result.current).toBe(false)
  })

  it("stops listening once unmounted", () => {
    const onDrop = vi.fn()
    const { unmount } = renderHook(() => useFileDrag(onDrop))
    unmount()
    expect(drag("dragover", FILES).defaultPrevented).toBe(false)
    drag("drop", FILES)
    expect(onDrop).not.toHaveBeenCalled()
  })
})
