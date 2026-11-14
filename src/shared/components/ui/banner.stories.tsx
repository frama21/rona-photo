import type { Meta, StoryObj } from "@storybook/react-vite"
import { Banner } from "./banner"
import { Button } from "./button"

const meta = {
  title: "shared/Banner",
  component: Banner,
  args: { title: "This project is read-only", children: "Changes cannot be saved." }
} satisfies Meta<typeof Banner>
export default meta
type Story = StoryObj<typeof meta>

export const Info: Story = { args: { tone: "info" } }
export const Warning: Story = { args: { tone: "warning" } }
export const Error: Story = { args: { tone: "error", title: "Saving failed" } }
export const WithAction: Story = {
  args: {
    tone: "warning",
    action: (
      <Button variant="outlined" size="small">
        Retry
      </Button>
    )
  }
}
