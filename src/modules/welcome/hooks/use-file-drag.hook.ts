import { useEffect, useState } from "react"
import { droppedEntries } from "@/shared/services/dropped-files.service"

/**
 * Tracks files being dragged over the window and hands the dropped entries to `onDrop`. Only drags that carry files
 * count (dragging text or a link does nothing), and the browser's own "open the file" default is prevented while active.
 * @param onDrop - Called with the dropped entries, read synchronously (they go stale after an await).
 * @returns Whether files are being dragged over the window right now.
 */
export function useFileDrag(onDrop: (entries: Array<FileSystemEntry | File>) => void): boolean {
  const [dragging, setDragging] = useState(false)
  useEffect(() => {
    let depth = 0
    /**
     * Whether a drag event carries files.
     * @param e - The drag event.
     * @returns True for a file drag.
     */
    const hasFiles = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"))
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setDragging(true)
    }
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault()
    }
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      if (e.dataTransfer) onDrop(droppedEntries(e.dataTransfer.items))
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
