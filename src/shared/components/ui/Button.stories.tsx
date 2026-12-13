import type { Meta, StoryObj } from "@storybook/react-vite"
import { Download } from "lucide-react"
import { Button } from "./Button"

const meta = { title: "shared/Button", component: Button, args: { children: "Export" } } satisfies Meta<
  typeof Button
>
export default meta
type Story = StoryObj<typeof meta>

export const Outlined: Story = {}
export const FlatAccent: Story = { args: { variant: "flat", color: "accent" } }
export const FlatDanger: Story = { args: { variant: "flat", color: "danger" } }
export const Elevated: Story = { args: { variant: "elevated" } }
export const Tonal: Story = { args: { variant: "tonal", color: "accent" } }
export const Text: Story = { args: { variant: "text" } }
export const Plain: Story = { args: { variant: "plain", color: "accent" } }
export const Small: Story = { args: { size: "small" } }
export const Large: Story = { args: { size: "large" } }
export const Block: Story = { args: { block: true } }
export const Disabled: Story = { args: { disabled: true } }
export const Loading: Story = { args: { loading: true, variant: "flat", color: "accent" } }
export const WithIcon: Story = {
  args: { variant: "flat", color: "accent", prependIcon: <Download aria-hidden="true" /> }
}
export const IconOnly: Story = {
  args: { icon: <Download aria-hidden="true" />, label: "Download", variant: "text" }
}
