import type { DesktopSectionProps } from "../types/panel-registry.types"
import { ColorSection } from "./ColorSection"
import { RegistryPanel } from "./RegistryPanel"

/** What the desktop accordion renders for a section: Color is the composed one, the rest come from the flat list. */
export function DesktopSection({ value }: DesktopSectionProps) {
  return value === "color" ? <ColorSection /> : <RegistryPanel value={value} compact={false} />
}
