/** One pooled value with the key it was made for. The pool lists the most recently used entry first. */
export interface PoolEntry<E> {
  key: string
  value: E
}

/** A cached mask-group coverage target and the frame that last used it. */
export interface CoverageSlot<T> {
  target: T
  used: number
}

/**
 * Everything a renderer keeps for one canvas size: the ping-pong, blur and coverage targets, the key the geometry
 * target `targets[0]` was last drawn for, and the cached final coverage of mask groups.
 */
export interface RenderSet<T> {
  targets: T[]
  blurTargets: T[]
  coverageTargets: T[]
  /** Key of the inputs `targets[0]` currently holds the geometry pass for (null: not drawn yet). */
  geometryKey: string | null
  /** Final coverage per group key, one single-channel target each. */
  coverage: Map<string, CoverageSlot<T>>
}
