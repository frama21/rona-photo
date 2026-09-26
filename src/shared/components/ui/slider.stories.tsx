import type { Meta, StoryObj } from "@storybook/react-vite"
import { Slider } from "./slider"

const meta: Meta<typeof Slider> = {
  title: "shared/Slider",
  component: Slider,
  args: { "aria-label": "Exposure", min: -5, max: 5, step: 0.01, defaultValue: [0.5] },
  decorators: [
    Story => (
      <div className="w-64">
        <Story />
      </div>
    )
  ]
}
export default meta
type Story = StoryObj<typeof Slider>

export const Default: Story = {}
export const WithValueText: Story = { args: { valueText: v => `${v > 0 ? "+" : ""}${v.toFixed(2)} EV` } }
export const Disabled: Story = { args: { disabled: true } }
