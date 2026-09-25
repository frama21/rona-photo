import type { Meta, StoryObj } from "@storybook/react-vite"
import { NumberField } from "./number-field"

const meta = {
  title: "shared/NumberField",
  component: NumberField,
  args: { "aria-label": "Exposure", value: 0.5, min: -5, max: 5, step: 0.01, decimals: 2 }
} satisfies Meta<typeof NumberField>
export default meta
type Story = StoryObj<typeof meta>

/** Shows `0,50` in Indonesian and `0.50` in English; typing `.` or `,` is accepted in both. */
export const Decimal: Story = {}
export const Integer: Story = {
  args: { "aria-label": "Temperature", value: 5500, min: 2000, max: 50000, step: 50, decimals: 0 }
}
export const Disabled: Story = { args: { disabled: true } }
