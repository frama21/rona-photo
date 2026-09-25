import type { Meta, StoryObj } from "@storybook/react-vite"
import { ToggleGroup, ToggleGroupItem } from "./toggle-group"

const meta: Meta = { title: "shared/ToggleGroup", component: ToggleGroup }
export default meta
type Story = StoryObj

export const Multiple: Story = {
  render: () => (
    <ToggleGroup type="multiple" aria-label="Flags" defaultValue={["pick"]}>
      <ToggleGroupItem value="pick">Pick</ToggleGroupItem>
      <ToggleGroupItem value="none">Unflagged</ToggleGroupItem>
      <ToggleGroupItem value="reject">Reject</ToggleGroupItem>
    </ToggleGroup>
  )
}
export const Single: Story = {
  render: () => (
    <ToggleGroup type="single" aria-label="View" defaultValue="grid">
      <ToggleGroupItem value="grid">Grid</ToggleGroupItem>
      <ToggleGroupItem value="loupe">Loupe</ToggleGroupItem>
    </ToggleGroup>
  )
}
