/**
 * Wraps the Develop viewer in the shared photo right-click menu (same actions as
 * Library, minus "Edit in Develop", plus "Enhancement"). The Enhancement dialog
 * itself is store-driven and mounted once per page.
 */
import { useEffect, useState } from "react"
import { DESKTOP_QUERY } from "@/app/config/breakpoints.config"
import type { ImageRecord } from "@/shared/entities/image-record"
import { useAppStore } from "@/app/stores"
import { ContextMenu, ContextMenuTrigger } from "@/shared/components/ui"
import { PhotoMenuItems } from "@/shared/components/photo-menu"

export function DevelopPhotoContextMenu({
  image,
  children
}: Readonly<{
  image: ImageRecord
  children: React.ReactElement
}>) {
  const openModal = useAppStore(s => s.ui.openModal)

  // Develop edits one photo at a time.
  /**
   * The photos the menu acts on: just this one.
   * @returns The photo ids.
   */
  const targetIds = () => [image.id]

  // Base UI's own touch long-press (500ms) opens this menu independent of pointer
  // events, so it can't be suppressed per-touch — it collides with the viewer's
  // long-press "peek before" gesture on mobile. Disable the whole menu there;
  // desktop right-click is unaffected.
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia(DESKTOP_QUERY).matches
  )
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_QUERY)
    /**
     * Tracks whether the desktop layout applies.
     * @param e - The media-query change.
     * @returns Nothing.
     */
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  return (
    <ContextMenu disabled={!isDesktop}>
      <ContextMenuTrigger render={children} />
      <PhotoMenuItems
        image={image}
        targetIds={targetIds}
        onEnhance={() => openModal("enhance", { imageIds: [image.id] })}
      />
    </ContextMenu>
  )
}
