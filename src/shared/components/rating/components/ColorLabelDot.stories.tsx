import type { Meta, StoryObj } from "@storybook/react-vite"
import { COLOR_LABELS } from "@/shared/entities/image-record"
import { ColorLabelDot } from "./ColorLabelDot"

const meta = { title: "domain/ColorLabelDot", component: ColorLabelDot, args: { label: "green" } } satisfies Meta<
  typeof ColorLabelDot
>
export default meta
type Story = StoryObj<typeof meta>

export const Green: Story = {}
export const AllLabels: Story = {
  render: () => (
    <div className="flex gap-3">
      {COLOR_LABELS.map(label => (
        <ColorLabelDot key={label} label={label} size={14} />
      ))}
    </div>
  )
}
