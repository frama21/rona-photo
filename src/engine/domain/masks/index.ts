export type {
  Mask,
  MaskKind,
  BrushMask,
  LinearMask,
  RadialMask,
  AIMask,
  BrushStroke,
  CombineMode
} from "./model/types"
export { createMask } from "./model/factory"
export { hydrateMasks, MAX_MASKS_PER_IMAGE } from "./model/hydrate"
export { groupMasks, combineModeOf, type MaskGroup } from "./model/groups"
export {
  linearFields,
  setLinearField,
  radialFields,
  setRadialField,
  nudgeMaskHandle,
  type LinearField,
  type RadialField,
  type MaskHandle,
  type MaskPatch
} from "./model/gradient-fields"
