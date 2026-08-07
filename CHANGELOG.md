# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.0] - 2026-08-07

### Added

- Light: the Auto button now follows its instant correction with an on-device AI refinement — a small CNN trained on MIT-Adobe FiveK nudges the same sliders a little further over roughly half a second and commits its own separate undo step ("AI Refine"), so the original one-click result is always still there to fall back to if the model isn't available.

## [1.2.0] - 2026-07-23

### Added

- Masking: radial gradient masks can now be rotated — drag the new handle on the ellipse, or use the Angle slider in the panel.

### Fixed

- Masking: brush Feather now actually softens a stroke's edge — previously it stayed close to a hard edge (in both the overlay and the applied effect) almost regardless of the slider; the live preview while painting now matches the committed result too.
- Masking: the on-canvas mask outline (the draggable line/ellipse) no longer lingers on screen after closing the Masking panel.
- Masking: the red overlay no longer gets stuck hidden after releasing an adjustment slider inside the Masking panel.

## [1.1.0] - 2026-07-22

### Added

- Crop: hard 90° rotate (left/right) alongside the existing horizontal/vertical flip, with a spin/mirror animation on the canvas to cover the instant transform.
- Masking: Select Subject and Select Background now run as a single automatic step — no click on the photo needed. A person is detected first (PicoDet-S), then segmented (U²-Net) within that region, or across the whole photo when no person is found.
- Masking: the brush tool gained dedicated Feather and Flow sliders (alongside the existing Size/Density/Invert), each with a hover tooltip, plus a two-ring cursor that previews the hard core and feathered edge of the next stroke.

### Fixed

- Masking: the red mask overlay would randomly disappear while adjusting brush Size/Feather/Flow or painting another stroke. Those brush-tool settings only affect future strokes and no longer hide the overlay.
- Masking: a brush-stroke alpha-to-RGB baking bug and a missing cap on the Density slider could make a mask under- or over-report its coverage; both now read/write the mask's red channel correctly.
- Masking: the live brush cursor's edge preview and color could visually mismatch the actual painted stroke while dragging.
- Crop: a race in the Crop panel's auto-arm effect could spiral into a runaway commit loop when the panel was already open on load.

### Changed

- Crop: opening the Crop panel now arms the crop tool and shows the grid immediately; closing it commits and disarms — replacing the old manual "Crop & Straighten" toggle button.
- Masking: the red overlay is now tied to the Masking panel being open (on top of the existing "Show overlay" switch), and hides while an adjustment slider is being dragged, reappearing on release.
- Masking: Select Subject/Background's model swapped from TinySAM to PicoDet-S + U²-Net (both Apache-2.0), removing the click-to-pick step entirely.
- Masking: the AI mask is now kept as a soft, continuous coverage map instead of a hard 50% cutoff, so partially-confident regions (e.g. light clothing blending into a background) are no longer dropped from the mask.
- Masking: Select Sky has been removed — it was a heuristic, never a real model, and is superseded by the more reliable Subject/Background pipeline.
- Masking: the Refine and Smooth controls have been removed from the panel.
