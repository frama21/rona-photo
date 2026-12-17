/** Shortcut actions the global keydown hands to Develop (see app/config/shortcuts). */
type EditorShortcut =
  | "beforeAfter"
  | "undo"
  | "redo"
  | "zoomIn"
  | "zoomOut"
  | "zoomFit"
  | "cropTool"
  | "spotTool"
  | "redEyeTool"
  | "brushTool"
  | "linearTool"
  | "radialTool"

/**
 * Every app event and its payload (ADR-0021). Modules never import each other: they talk through the global stores,
 * modals, or these events.
 */
export interface AppEvents {
  /** Photos whose saved edit settings changed outside Develop (sync, paste, exposure matching). */
  "images-changed": { ids: string[] }
  /** A photo whose pixels were replaced (an AI enhancement written over the original). */
  "image-replaced": { id: string }
  /** Photos removed from the catalog (deleted, or the whole project closed: `ids` is then empty and `all` true). */
  "images-removed": { ids: string[]; all?: boolean }
  /** A rating, flag or colour label was set on photos (from any source: keys, menus, Compare): the HUD confirms it. */
  "photo-marked": { kind: "rating" | "flag" | "label"; ids: string[]; value: string | number }
  /** A global shortcut aimed at the editor; Develop handles it while mounted. */
  shortcut: { action: EditorShortcut }
  /** Asks whether the user is dragging a control that edits a photo; Develop answers true while one is held. */
  adjusting: undefined
  /** Browser Back: an open module overlay (a mobile sheet or drawer) closes itself and reports it handled. */
  back: undefined
}

export type AppEventName = keyof AppEvents

/** A listener; a `request` listener returns true when it handled the event. */
export type AppEventListener<K extends AppEventName> = (payload: AppEvents[K]) => boolean | void
