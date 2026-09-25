/**
 * Every app event and its payload (ADR-0021). Modules never import each other: they talk through the global stores,
 * modals, or these events.
 */
export interface AppEvents {
  /** Photos whose saved edit settings changed outside Develop (sync, paste, exposure matching). */
  "images-changed": { ids: string[] }
  /** A photo whose pixels were replaced (an AI enhancement written over the original). */
  "image-replaced": { id: string }
  /** Browser Back: an open module overlay (a mobile sheet or drawer) closes itself and reports it handled. */
  back: undefined
}

export type AppEventName = keyof AppEvents

/** A listener; a `request` listener returns true when it handled the event. */
export type AppEventListener<K extends AppEventName> = (payload: AppEvents[K]) => boolean | void
