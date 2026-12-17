// The door of this engine (ADR-0058): code outside core imports from here only.
export { HISTORY_LIMIT } from "./constants"
export {
  addMask,
  addSnapshot,
  applyEdit,
  commit,
  jumpTo,
  panelForPath,
  patchMask,
  removeMask,
  removeSnapshot,
  resetState,
  revertEdit,
  setMaskValue,
  setValue
} from "./helpers"
export type { EditState, Look, Stamp } from "./types"
