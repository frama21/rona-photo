import { useEffect, useState } from "react"
import { droppedEntries, droppedHandles } from "@/shared/services/dropped-files.service"

/**
 * Tracks files being dragged over the window and hands the dropped entries to `onDrop`. Only drags that carry files
 * count (dragging text or a link does nothing), and the browser's own "open the file" default is prevented while active.
 * @param onDrop - Called with the dropped entries and their handle promises, read synchronously (they go stale after an await).
 * @returns Whether files are being dragged over the window right now.
 */
export function useFileDrag(
  onDrop: (entries: Array<FileSystemEntry | File>, handles: Array<Promise<FileSystemHandle | null>>) => void
): boolean {
  const [dragging, setDragging] = useState(false)
  useEffect(() => {
    let depth = 0
    /**
     * Whether a drag event carries files.
     * @param e - The drag event.
     * @returns True for a file drag.
     */
    const hasFiles = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"))
    /**
     * A file drag entered the window.
     * @param e - The drag event.
     */
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setDragging(true)
    }
    /**
     * Allows the drop while files are over the window.
     * @param e - The drag event.
     */
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault()
    }
    /**
     * A file drag left an element or the window.
     * @param e - The drag event.
     */
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    /**
     * Hands the dropped entries on.
     * @param e - The drag event.
     */
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      if (e.dataTransfer) onDrop(droppedEntries(e.dataTransfer.items), droppedHandles(e.dataTransfer.items))
    }
    window.addEventListener("dragenter", enter)
    window.addEventListener("dragover", over)
    window.addEventListener("dragleave", leave)
    window.addEventListener("drop", drop)
    return () => {
      window.removeEventListener("dragenter", enter)
      window.removeEventListener("dragover", over)
      window.removeEventListener("dragleave", leave)
      window.removeEventListener("drop", drop)
    }
  }, [onDrop])
  return dragging
}
