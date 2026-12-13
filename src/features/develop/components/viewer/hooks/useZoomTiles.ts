/**
 * Full-resolution detail when zooming in Develop (ADR-0051). Past the Smart Preview's resolution the viewer asks the zoom
 * worker for tiles of the visible region, at the display's resolution, and draws them over the normal canvas: the
 * normal render stays underneath, panning keeps the tiles it has, and any edit drops them until the edit settles.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { getOriginalBlob } from "@/shared/services/catalog"
import { deviceHints } from "@/shared/services/catalog/helpers/import-profile.helpers"
import { useAppStore } from "@/app/stores"
import { croppedDimensions } from "@/core/render/helpers/crop-math.helpers"
import { grainSeedFor } from "@/shared/services/catalog"
import { ZOOM_DEBOUNCE_MS, ZOOM_TILES_FROM } from "@/core/export/constants/zoom-tiles.constants"
import { canZoomFullRes } from "@/core/export/helpers/zoom-gate.helpers"
import { planZoomTiles, zoomTileKey } from "@/core/export/helpers/zoom-plan.helpers"
import { ZoomTileCache } from "@/core/export/services/zoom-tile-cache.service"
import { useEditorStore } from "../../../stores/editor.store"
import { closeZoomSession, openZoomSession, requestZoomTiles } from "../../../services/zoom-tiles-client.service"
import { loadZoomSetup, zoomSetupKey, zoomSourceFormat } from "../helpers/zoom-tiles.helpers"
import type { UseZoomTilesInput, ZoomTilesView } from "../types/use-zoom-tiles.types"

type Status = "idle" | "opening" | "ready" | "failed"

/**
 * Drives the zoom tiles of the open photo: the worker session, the requests and the overlay canvas.
 * @param input - The photo, the renderer state, the viewer geometry and whether the tiles must stay hidden.
 * @returns The overlay canvas, its box, and whether to show it and the "Preview detail" label.
 */
export function useZoomTiles({ image, pipeline, geometry, suppressed }: UseZoomTilesInput): ZoomTilesView {
  const { hasOutput, displayScale, dispW, dispH, containerW, containerH } = geometry
  const zoom = useEditorStore(s => s.zoom)
  const pan = useEditorStore(s => s.pan)
  const renderVersion = useEditorStore(s => s.renderVersion)
  const [status, setStatus] = useState<Status>("idle")
  const [hasTiles, setHasTiles] = useState(false)
  const overlayRef = useRef<HTMLCanvasElement>(null)
  const cache = useRef(new ZoomTileCache()).current
  const epoch = useRef("")
  /** Size of the worker's decoded source, once open. */
  const source = useRef<{ width: number; height: number } | null>(null)
  const sentSetup = useRef<string | null>(null)
  const flight = useRef<{ cancel: () => void } | null>(null)
  const generation = useRef(0)
  const openedFor = useRef<string | null>(null)

  const zoomedIn = hasOutput && zoom !== 0 && displayScale > ZOOM_TILES_FROM && !image.unsupported
  const nav = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { deviceMemory?: number })
  const hints = deviceHints()
  const allowed = canZoomFullRes({
    touch: hints.coarsePointer === true || hints.isIOS,
    width: image.dimensions.width,
    height: image.dimensions.height,
    deviceMemoryGB: nav?.deviceMemory,
    gpu: pipeline.gpuAvailable && pipeline.activeBackend !== null
  })

  // The part of the frame the container shows, in CSS pixels of the frame: the overlay covers just that.
  const left0 = (dispW - containerW) / 2 - pan.x
  const top0 = (dispH - containerH) / 2 - pan.y
  const box = {
    left: Math.max(0, left0),
    top: Math.max(0, top0),
    width: Math.max(0, Math.min(dispW, left0 + containerW) - Math.max(0, left0)),
    height: Math.max(0, Math.min(dispH, top0 + containerH) - Math.max(0, top0))
  }
  const boxRef = useRef({ ...box, dispW })
  boxRef.current = { ...box, dispW }

  const redraw = useCallback(() => {
    const canvas = overlayRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return
    const { left, top, width, height, dispW: frameW } = boxRef.current
    const dpr = devicePixelRatio || 1
    const pw = Math.max(1, Math.round(width * dpr))
    const ph = Math.max(1, Math.round(height * dpr))
    if (canvas.width !== pw) canvas.width = pw
    if (canvas.height !== ph) canvas.height = ph
    ctx.clearRect(0, 0, pw, ph)
    for (const tile of cache.entries()) {
      const k = (frameW / tile.outputWidth) * dpr // device pixels per tile pixel
      const x0 = Math.round(tile.rect.x * k - left * dpr)
      const y0 = Math.round(tile.rect.y * k - top * dpr)
      const x1 = Math.round((tile.rect.x + tile.rect.width) * k - left * dpr)
      const y1 = Math.round((tile.rect.y + tile.rect.height) * k - top * dpr)
      ctx.drawImage(tile.bitmap, x0, y0, x1 - x0, y1 - y0)
    }
  }, [cache])
  useLayoutEffect(redraw, [redraw, box.left, box.top, box.width, box.height, dispW])

  // The session lives as long as the photo is open: it opens at the first zoom past the preview, and goes with the photo.
  const wantsSession = zoomedIn && allowed
  useEffect(() => {
    if (!wantsSession || openedFor.current === image.id) return
    openedFor.current = image.id
    const gen = generation.current
    setStatus("opening")
    void (async () => {
      const original = await getOriginalBlob(image).catch(() => null)
      if (gen !== generation.current) return
      if (!original) return setStatus("failed")
      const { editSettings, masks } = useEditorStore.getState()
      const { setup, transfer } = await loadZoomSetup(editSettings, masks)
      if (gen !== generation.current) return
      const opened = await openZoomSession(
        {
          imageId: image.id,
          source: original,
          sourceName: image.fileName,
          sourceFormat: zoomSourceFormat(image),
          sourceWidth: image.dimensions.width,
          sourceHeight: image.dimensions.height,
          gpuBackend: useAppStore.getState().ui.gpuBackend,
          hints: { coarsePointer: hints.coarsePointer, isIOS: hints.isIOS },
          retouch: editSettings.retouch,
          setup
        },
        transfer
      )
      if (gen !== generation.current) return
      sentSetup.current = zoomSetupKey(editSettings, masks)
      source.current = opened.ok ? { width: opened.width, height: opened.height } : null
      setStatus(opened.ok ? "ready" : "failed")
    })()
  }, [wantsSession, image]) // oxlint-disable-line react-hooks/exhaustive-deps

  // Photo change or leaving Develop: end the session and drop the tiles.
  useEffect(
    () => () => {
      generation.current++
      openedFor.current = null
      flight.current?.cancel()
      flight.current = null
      source.current = null
      sentSetup.current = null
      cache.setEpoch("")
      void closeZoomSession()
      setStatus("idle")
      setHasTiles(false)
    },
    [image.id, cache]
  )

  // Any edit changes the look: drop the tiles at once, and ask again when the edit has settled.
  useEffect(() => {
    const next = `${image.id}:${renderVersion}`
    if (next === epoch.current) return
    epoch.current = next
    if (cache.setEpoch(next)) {
      flight.current?.cancel()
      setHasTiles(false)
      redraw()
    }
  }, [image.id, renderVersion, cache, redraw])

  // Pan, zoom or edit settled: render the tiles of the visible region that are not cached yet.
  useEffect(() => {
    if (status !== "ready" || !zoomedIn || suppressed) return
    const timer = setTimeout(() => {
      const size = source.current
      if (!size) return
      const forEpoch = epoch.current
      const { editSettings, masks } = useEditorStore.getState()
      const full = croppedDimensions(size.width, size.height, editSettings, true)
      const plan = planZoomTiles(
        { dispW, dispH, containerW, containerH, panX: pan.x, panY: pan.y },
        full.width,
        full.height,
        devicePixelRatio || 1
      )
      if (!plan) return
      const keys = plan.tiles.map(t => zoomTileKey(plan.outputWidth, t))
      cache.touch(keys)
      const missing = plan.tiles.filter((_, i) => !cache.has(keys[i]))
      // Tiles that left the viewport are not wanted any more: the earlier request stops after its current tile.
      flight.current?.cancel()
      flight.current = null
      if (!missing.length) return
      void (async () => {
        const setupKey = zoomSetupKey(editSettings, masks)
        const fresh = setupKey === sentSetup.current ? null : await loadZoomSetup(editSettings, masks)
        if (epoch.current !== forEpoch) {
          for (const b of fresh?.transfer ?? []) (b as ImageBitmap).close()
          return
        }
        if (fresh) sentSetup.current = setupKey
        flight.current = requestZoomTiles(
          {
            settings: editSettings,
            masks,
            grainSeed: grainSeedFor(image),
            outputWidth: plan.outputWidth,
            outputHeight: plan.outputHeight,
            tiles: missing,
            setup: fresh?.setup
          },
          fresh?.transfer ?? [],
          (rect, bitmap) => {
            if (epoch.current !== forEpoch) return bitmap.close()
            cache.put(zoomTileKey(plan.outputWidth, rect), { outputWidth: plan.outputWidth, rect, bitmap })
            setHasTiles(true)
            redraw()
          }
        )
      })()
    }, ZOOM_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [
    status,
    zoomedIn,
    suppressed,
    renderVersion,
    dispW,
    dispH,
    containerW,
    containerH,
    pan.x,
    pan.y,
    cache,
    redraw,
    image
  ])

  return {
    overlayRef,
    box,
    shown: hasTiles && zoomedIn && !suppressed,
    previewDetail: zoomedIn && (!allowed || status === "failed")
  }
}
