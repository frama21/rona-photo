import type { Meta, StoryObj } from "@storybook/react-vite"
import { RatingStars } from "./RatingStars"

const meta = { title: "domain/RatingStars", component: RatingStars, args: { rating: 3 } } satisfies Meta<
  typeof RatingStars
>
export default meta
type Story = StoryObj<typeof meta>

export const Interactive: Story = { args: { onChange: () => {} } }
export const Small: Story = { args: { onChange: () => {}, size: "sm" } }
export const ReadOnly: Story = { args: { readOnly: true } }
export const Unrated: Story = { args: { rating: 0, onChange: () => {} } }
