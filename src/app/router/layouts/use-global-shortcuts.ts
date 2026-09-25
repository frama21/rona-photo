/**
 * Global keyboard shortcut handling (UID §11.1, PRD FR-SYS-003).
 * One window-level keydown listener dispatching to store actions.
 */
import { useEffect } from "react"
import { useAppStore } from "@/app/stores"
import type { AppStore } from "@/app/stores"
import { visibleImages } from "@/app/stores/catalog/services"
import type { ColorLabel, Flag, Rating } from "@/shared/entities/image-record"
import {
  SHORTCUTS,
  matchShortcut,
  effectiveShortcut,
  type ShortcutAction,
  isCharacterShortcut,
  type ShortcutDef
} from "@/app/config/shortcuts"
import { MAX_ZOOM, MIN_ZOOM } from "@/app/config/app.config"

/**
 * A dialog or menu owns the keyboard while focus is inside it (SRS-CTL-017: no shortcuts while an overlay captures keys).
 * @param target - The event target.
 * @returns True inside a dialog or menu.
 */
function isInsideOverlay(target: EventTarget | null): boolean {
  return (
    target instanceof Element && target.closest('[role="dialog"], [role="alertdialog"], [role="menu"]') !== null
  )
}

/**
 * Whether focus is in a text field (shortcuts must not fire while typing).
 * @param target - The event target.
 * @returns True for an editable element.
 */
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable
}

/**
 * Ids the rating/label/flag shortcuts should apply to.
 * @param state - The store state.
 * @returns The selection, else the active photo.
 */
function targetIds(state: AppStore): string[] {
  const { selectedImageIds, activeImageId } = state.catalog
  if (selectedImageIds.length > 0) return selectedImageIds
  return activeImageId ? [activeImageId] : []
}

/**
 * The photos visible in the grid, in order.
 * @param state - The store state.
 * @returns Their ids.
 */
function visibleIds(state: AppStore): string[] {
  const c = state.catalog
  return visibleImages(c.images, c.filter, c.sort, c.collections, c.smartCollections).map(img => img.id)
}

/**
 * Moves to the next or previous visible photo.
 * @param state - The store state.
 * @param delta - 1 for next, -1 for previous.
 */
function stepImage(state: AppStore, delta: 1 | -1): void {
  const ids = visibleIds(state)
  if (ids.length === 0) return
  const current = state.catalog.activeImageId
  const index = current ? ids.indexOf(current) : -1
  const next =
    index === -1
      ? delta === 1
        ? ids[0]
        : ids[ids.length - 1]
      : ids[Math.min(ids.length - 1, Math.max(0, index + delta))]
  if (!next || next === current) return
  state.catalog.selectImage(next)
  if (state.ui.view === "develop") {
    state.editor.openInEditor(next)
  }
}

/**
 * Toggles a colour label on the target photos.
 * @param state - The store state.
 * @param label - The label.
 */
function setLabel(state: AppStore, label: Exclude<ColorLabel, "none">): void {
  const ids = targetIds(state)
  if (ids.length === 0) return
  const active = state.catalog.images.find(img => img.id === ids[0])
  // Toggle off when the label is already applied
  const next: ColorLabel = active && active.colorLabel === label ? "none" : label
  state.catalog.setColorLabel(ids, next)
}

/**
 * Sets a flag on the target photos.
 * @param state - The store state.
 * @param flag - The flag.
 */
function setFlag(state: AppStore, flag: Flag): void {
  const ids = targetIds(state)
  if (ids.length === 0) return
  state.catalog.setFlag(ids, flag)
}

/**
 * Rating keys toggle, mirroring the label keys: pressing the star count an
 * image already carries clears it. UID §11.1 hands the whole '6-0' row to the
 * colour labels, which leaves no key for "remove rating" — this is how the
 * rating still gets cleared from the keyboard.
 * @param state - The store state.
 * @param rating - The star count.
 */
function setRating(state: AppStore, rating: Rating): void {
  const ids = targetIds(state)
  if (ids.length === 0) return
  const active = state.catalog.images.find(img => img.id === ids[0])
  const next: Rating = active && active.rating === rating ? 0 : rating
  state.catalog.setRating(ids, next)
}

/** Enters or leaves browser fullscreen. */
function toggleFullscreen(): void {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => undefined)
  } else {
    document.documentElement.requestFullscreen().catch(() => undefined)
  }
}

/**
 * Runs a shortcut's action if it applies in the current view.
 * @param action - The action.
 * @param state - The store state.
 * @returns True when the action ran (the key is then consumed).
 */
function runAction(action: ShortcutAction, state: AppStore): boolean {
  const inDevelop = state.ui.view === "develop"
  switch (action) {
    case "gridView":
      state.catalog.setView("grid")
      state.ui.setView("library")
      return true
    case "developView": {
      const id = state.catalog.activeImageId
      if (!id) return false
      state.editor.openInEditor(id)
      state.ui.setView("develop")
      return true
    }
    case "loupeView":
      state.catalog.setView("loupe")
      state.ui.setView("library")
      return true
    case "fullscreen":
      toggleFullscreen()
      return true
    case "lightsOut":
      state.ui.toggleLightsOut()
      return true
    case "beforeAfter":
      state.editor.setBeforeAfter(!state.editor.beforeAfter)
      return true
    case "rate1":
      setRating(state, 1)
      return true
    case "rate2":
      setRating(state, 2)
      return true
    case "rate3":
      setRating(state, 3)
      return true
    case "rate4":
      setRating(state, 4)
      return true
    case "rate5":
      setRating(state, 5)
      return true
    case "labelRed":
      setLabel(state, "red")
      return true
    case "labelYellow":
      setLabel(state, "yellow")
      return true
    case "labelGreen":
      setLabel(state, "green")
      return true
    case "labelBlue":
      setLabel(state, "blue")
      return true
    case "labelPurple":
      setLabel(state, "purple")
      return true
    case "flagPick":
      setFlag(state, "pick")
      return true
    case "flagReject":
      setFlag(state, "reject")
      return true
    case "flagUnflag":
      setFlag(state, "none")
      return true
    case "undo":
      if (!inDevelop) return false
      state.editor.undo()
      return true
    case "redo":
      if (!inDevelop) return false
      state.editor.redo()
      return true
    case "selectAll":
      state.catalog.selectAll(visibleIds(state))
      return true
    case "deselect":
      state.catalog.clearSelection()
      return true
    case "zoomIn": {
      const z = state.editor.zoom
      state.editor.setZoom(Math.min(MAX_ZOOM, z === 0 ? 1.25 : z * 1.25))
      return true
    }
    case "zoomOut": {
      const z = state.editor.zoom
      state.editor.setZoom(Math.max(MIN_ZOOM, z === 0 ? 1 / 1.25 : z / 1.25))
      return true
    }
    case "zoomFit":
      state.editor.setZoom(0)
      return true
    case "cropTool":
      state.editor.setActiveTool("crop")
      return true
    case "spotTool":
      state.editor.setActiveTool("heal")
      return true
    case "redEyeTool":
      state.editor.setActiveTool("redeye")
      return true
    case "brushTool":
      state.editor.setActiveTool("brush")
      return true
    case "linearTool":
      state.editor.setActiveTool("linear")
      return true
    case "radialTool":
      state.editor.setActiveTool("radial")
      return true
    case "quickExport":
      state.ui.setExportDialogOpen(true)
      return true
    case "prevImage":
      stepImage(state, -1)
      return true
    case "nextImage":
      stepImage(state, 1)
      return true
  }
}

/**
 * Installs the app-wide keydown listener. Mount once (e.g. in the app root).
 * Context-scoped shortcuts win over global ones on the same key — in Develop
 * the '0' key means "fit to screen", in Library it means "remove rating".
 */
export function useGlobalShortcuts(): void {
  useEffect(() => {
    /**
     * Matches a key press against the effective shortcuts and runs the first action that applies.
     * @param e - The keyboard event.
     */
    function onKeyDown(e: KeyboardEvent): void {
      if (e.defaultPrevented || e.repeat) return
      if (isEditableTarget(e.target) || isInsideOverlay(e.target)) return

      const state = useAppStore.getState()
      const view = state.ui.view
      const context: ShortcutDef["context"] | undefined =
        view === "develop" ? "develop" : view === "library" ? "library" : undefined

      const overrides = state.ui.shortcutOverrides
      let globalMatch: ShortcutAction | null = null
      let contextMatch: ShortcutAction | null = null
      for (const [name, baseDef] of Object.entries(SHORTCUTS) as Array<[ShortcutAction, ShortcutDef]>) {
        const def = effectiveShortcut(baseDef, overrides[name])
        if (!matchShortcut(e, def)) continue
        if (!state.ui.singleKeyShortcuts && isCharacterShortcut(def)) continue
        if (def.context) {
          if (def.context === context && contextMatch === null) contextMatch = name
        } else if (globalMatch === null) {
          globalMatch = name
        }
      }

      const action = contextMatch ?? globalMatch
      if (!action) return
      if (runAction(action, state)) {
        e.preventDefault()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])
}
