import type { Meta, StoryObj } from "@storybook/react-vite"
import { Download } from "lucide-react"
import { Button } from "./button"

const meta = { title: "shared/Button", component: Button, args: { children: "Export" } } satisfies Meta<
  typeof Button
>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Secondary: Story = { args: { variant: "secondary" } }
export const Outline: Story = { args: { variant: "outline" } }
export const Ghost: Story = { args: { variant: "ghost" } }
export const Disabled: Story = { args: { disabled: true } }
export const Loading: Story = {
  args: { loading: true },
  render: args => (
    <Button {...args}>
      <Download aria-hidden="true" /> Export
    </Button>
  )
}
export const WithIcon: Story = {
  render: args => (
    <Button {...args}>
      <Download aria-hidden="true" /> Export
    </Button>
  )
}
export const IconOnly: Story = {
  args: { size: "icon", "aria-label": "Download", children: <Download aria-hidden="true" /> }
}
