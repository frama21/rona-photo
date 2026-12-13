import { BY_VALUE } from "../constants/panel-registry.constants"
import type { RegistryPanelProps } from "../types/panel-registry.types"

/** One panel from the registry (nothing for an unknown id). */
export function RegistryPanel({ value, compact }: RegistryPanelProps) {
  const Panel = BY_VALUE.get(value)?.Panel
  return Panel ? <Panel compact={compact} /> : null
}
