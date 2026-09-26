export interface MobileEditToolsProps {
  active: string
  /** The active tool's sliders are tucked away (re-tapping the tool toggles them). */
  collapsed?: boolean
  onChange: (toolId: string) => void
}
