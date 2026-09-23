import type { Meta, StoryObj } from "@storybook/react-vite"
import { Switch } from "./switch"

const meta = { title: "shared/Switch", component: Switch, args: { "aria-label": "Show overlay" } } satisfies Meta<
  typeof Switch
>
export default meta
type Story = StoryObj<typeof meta>

export const Off: Story = {}
export const On: Story = { args: { defaultChecked: true } }
export const Disabled: Story = { args: { disabled: true } }
