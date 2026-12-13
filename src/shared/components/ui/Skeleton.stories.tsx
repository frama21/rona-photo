import type { Meta, StoryObj } from "@storybook/react-vite"
import { Skeleton } from "./Skeleton"

const meta = { title: "shared/Skeleton", component: Skeleton } satisfies Meta<typeof Skeleton>
export default meta
type Story = StoryObj<typeof meta>

/** The loading state of a thumbnail. */
export const Loading: Story = { args: { className: "h-24 w-36 rounded" } }
