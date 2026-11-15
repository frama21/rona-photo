export interface PreviewPaneProps {
  /** The rendered picture, when there is one. */
  url: string | null
  /** The sentence in the frame while there is no picture (idle hint, or "Rendering preview…"). */
  message: string
  /** The name of the previewed item: a caption under the frame. */
  caption?: string
}
