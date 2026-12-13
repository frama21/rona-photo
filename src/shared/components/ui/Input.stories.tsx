import type { Meta, StoryObj } from "@storybook/react-vite"
import { Input } from "./Input"

const meta = { title: "shared/Input", component: Input, args: { "aria-label": "Title" } } satisfies Meta<
  typeof Input
>
export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = { args: { placeholder: "Title" } }
export const Filled: Story = { args: { defaultValue: "Sunrise at Uluwatu" } }
export const Disabled: Story = { args: { disabled: true, defaultValue: "Locked" } }
export const Invalid: Story = { args: { "aria-invalid": true, defaultValue: "??" } }
