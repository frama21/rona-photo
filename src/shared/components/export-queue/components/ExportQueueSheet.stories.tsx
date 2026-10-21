import type { Meta, StoryObj } from "@storybook/react-vite"
import { ExportQueueSheet } from "./ExportQueueSheet"
import {
  addFailedExport,
  addReadyExport,
  beginExportQueue,
  dismissExportQueue,
  finishExportQueue,
  updateExportQueue
} from "../services/export-queue.service"

const file = (name: string) => new File([new Uint8Array(4)], name, { type: "image/jpeg" })

/** A batch in progress with two files ready to share. */
async function running() {
  dismissExportQueue()
  beginExportQueue(5, "Exporting 3 of 5", () => undefined)
  updateExportQueue(3, 48, "Exporting 3 of 5 — about 1m 10s left")
  addReadyExport("story", file("IMG_7572.jpg"))
  addReadyExport("story", file("IMG_7573.jpg"))
  return {}
}

/** A finished batch with one failed photo. */
async function doneWithFailure() {
  dismissExportQueue()
  beginExportQueue(3, "Exporting", () => undefined)
  addReadyExport("story", file("IMG_7572.jpg"))
  addFailedExport(
    "IMG_7574.DNG",
    "Not enough memory on this device for this photo, even with the smallest tiles",
    "story-3"
  )
  finishExportQueue()
  return {}
}

const meta = {
  title: "shared/ExportQueueSheet",
  component: ExportQueueSheet,
  parameters: { layout: "fullscreen" }
} satisfies Meta<typeof ExportQueueSheet>
export default meta
type Story = StoryObj<typeof meta>

// Loaders fill the queue before the first render, so the story never changes after mount (axe runs on it once).
export const Running: Story = { loaders: [running] }

export const DoneWithFailure: Story = { loaders: [doneWithFailure] }
