import type { Meta, StoryObj } from "@storybook/react-vite"
import { PanelFallback } from "./panel-fallback"

const meta = { title: "shared/PanelFallback", component: PanelFallback } satisfies Meta<typeof PanelFallback>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { rows: 4 } }
