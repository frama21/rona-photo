# Product Requirements Document (PRD)

# LUMEN — Client-Side Photo Editor & Lightroom Alternative

**Version:** 1.0.0  
**Date:** July 2026  
**Status:** Draft — original product intent; shipped state lives in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) and [SPEC.md](SPEC.md)  
**Author:** Product Team  
**Classification:** Internal / Open Source

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Vision & Mission](#2-vision--mission)
3. [Target Audience & User Personas](#3-target-audience--user-personas)
4. [Functional Requirements](#4-functional-requirements)
5. [Non-Functional Requirements](#5-non-functional-requirements)
6. [Data Requirements & Persistence](#6-data-requirements--persistence)
7. [Constraints, Assumptions & Dependencies](#7-constraints-assumptions--dependencies)
8. [Success Metrics & KPIs](#8-success-metrics--kpis)
9. [Release Roadmap & Phases](#9-release-roadmap--phases)
10. [Appendices](#10-appendices)

---

## 1. Executive Summary

**LUMEN** is a fully client-side, browser-based Single Page Application (SPA) photo editor designed to replace Adobe Lightroom for professional photographers, content creators, and photo editing teams. Built as a Progressive Web App (PWA), LUMEN operates entirely within the user's browser — no server uploads, no cloud processing, no subscription walls. All image decoding, processing, AI inference, and data persistence happen locally on the client device.

The application supports the complete professional photography workflow: import → organize → cull/rate → non-destructively edit → batch process → export. It handles all major RAW formats, implements advanced masking with AI assistance, provides comprehensive color grading tools, and maintains full edit history with snapshot capabilities.

**Key Differentiators:**

- 100% client-side processing (privacy-first, zero latency)
- Full RAW format support via WebAssembly decoders
- Client-side AI (TensorFlow.js / ONNX Runtime Web) for auto-masking, auto-enhance, and AI noise reduction
- Non-destructive editing with XMP/JSON sidecar compatibility
- Identical feature parity across desktop and mobile
- Open-source architecture with Feature Sliced Design

---

## 2. Vision & Mission

### 2.1 Vision

To democratize professional photo editing by delivering a powerful, free, open-source alternative to proprietary desktop software — accessible from any device with a modern web browser.

### 2.2 Mission

- Empower photographers with a zero-cost, privacy-respecting editing environment
- Deliver desktop-class editing capabilities in a browser without compromising on performance
- Build a sustainable open-source ecosystem where teams can self-host, customize, and extend
- Prove that client-side web technologies (WebAssembly, WebGPU, Web Workers) can rival native applications

### 2.3 Core Principles

1. **Privacy by Design:** No image ever leaves the user's device
2. **Feature Parity:** Desktop and mobile share identical capabilities
3. **Professional Grade:** Every tool must satisfy working professionals, not just hobbyists
4. **Open & Extensible:** Open source, well-documented, community-driven
5. **Performance First:** 60fps UI, sub-100ms tool response, smooth 100MP+ navigation

---

## 3. Target Audience & User Personas

### 3.1 Primary Segments

| Segment                        | Description                                       | Pain Points                                                 | Key Needs                                                           |
| ------------------------------ | ------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------- |
| **Professional Photographers** | Wedding, portrait, landscape, commercial shooters | Subscription fatigue, vendor lock-in, cloud dependency      | Fast culling, batch editing, reliable RAW support, preset workflows |
| **Content Creators**           | YouTubers, Instagram creators, bloggers           | Need quick turnaround, mobile editing, consistent aesthetic | One-tap presets, mobile-first UI, fast export                       |
| **Photo Editors / Retouchers** | Post-production specialists working in teams      | Collaboration, non-destructive workflow, history tracking   | Sync edits, sidecar compatibility, version control                  |
| **Open Source Contributors**   | Developers building on/improving the platform     | Clean architecture, good docs, plugin potential             | Readable code, FSD structure, comprehensive tests                   |

### 3.2 User Personas

#### Persona A: "Maya" — Wedding Photographer

- **Age:** 32 | **Location:** Jakarta | **Gear:** Canon R5 (CR3), Sony A7IV (ARW)
- **Workflow:** Shoots 3,000–5,000 RAWs per wedding. Culls to ~500 keepers. Edits 200 hero shots. Delivers within 48 hours.
- **Needs:**
  - Fast thumbnail generation and culling (star ratings + color labels)
  - Batch sync edits across similar lighting conditions
  - Reliable CR3 and ARW decoding
  - Non-destructive editing with easy reset
  - Export presets for web (sRGB, 2048px long edge, 80% JPEG) and print (Adobe RGB, TIFF)
- **Device Usage:** 80% desktop (27" monitor) for editing, 20% tablet (iPad Pro) for client preview

#### Persona B: "Rizky" — Travel Content Creator

- **Age:** 26 | **Location:** Bali | **Gear:** Fujifilm X-T5 (RAF), DJI Mini 4 Pro (DNG)
- **Workflow:** Shoots daily. Edits on-the-go. Posts within hours. Needs consistent "look" across platforms.
- **Needs:**
  - Mobile-first touch editing with gestures
  - Quick apply presets and sync to cloud (manual export)
  - PWA offline capability for editing on flights
  - Fast export to multiple social media aspect ratios
  - AI auto-enhance for quick baseline corrections
- **Device Usage:** 60% mobile (iPhone 15 Pro Max), 40% laptop (MacBook Air)

#### Persona C: "Dewi" — Photo Editor (Team Lead)

- **Age:** 35 | **Location:** Surabaya | **Studio:** 5 photographers, shared editing standards
- **Workflow:** Receives RAWs from photographers. Applies studio preset. Fine-tunes per image. Exports to client gallery.
- **Needs:**
  - Import and apply studio preset packs (.lrtemplate + JSON)
  - Share presets with team via file export/import
  - Sidecar compatibility with Lightroom for hybrid workflows
  - History/snapshots for creative exploration
  - Batch export with consistent naming conventions
- **Device Usage:** 100% desktop (dual 4K monitors)

---

## 4. Functional Requirements

### 4.1 Module Overview

```
┌─────────────────────────────────────────────────────────────┐
│  LUMEN FUNCTIONAL ARCHITECTURE                             │
├─────────────────────────────────────────────────────────────┤
│  L1: CATALOG & COLLECTIONS                                  │
│  L2: METADATA & ORGANIZATION                                │
│  L3: DEVELOP / EDITING PIPELINE                             │
│     ├─ L3.1: Light & Color                                  │
│     ├─ L3.2: Color Grading                                  │
│     ├─ L3.3: Effects & Detail                               │
│     ├─ L3.4: Optics & Geometry                              │
│     ├─ L3.5: Masking & Selection                            │
│     ├─ L3.6: Healing & Clone                                │
│     └─ L3.7: Crop & Transform                               │
│  L4: PRESETS & SYNC                                         │
│  L5: EXPORT & DELIVERY                                      │
│  L6: HISTORY, SNAPSHOTS & VERSIONING                        │
│  L7: AI & AUTOMATION                                        │
│  L8: SYSTEM & PWA                                           │
└─────────────────────────────────────────────────────────────┘
```

---

### 4.2 L1: Catalog & Collections (P0)

#### FR-CAT-001: Project-Based Catalog

- The application shall organize photos into **Projects** (top-level containers)
- Each Project maps to a folder on the user's file system via File System Access API
- A project database (`.lumen-db.json`) is auto-created inside the project folder
- Database auto-updates on every operation (import, edit, organize, delete)

#### FR-CAT-002: Import Workflow

- Support importing via:
  - Folder selection (recursive scan)
  - Drag-and-drop files/folders
  - File System Access API directory picker
- Supported import formats: CR2, CR3, NEF, NRW, ARW, RAF, ORF, RW2, DNG, JPEG, PNG, TIFF, HEIC/HEIF
- During import, system shall:
  - Extract EXIF metadata (camera, lens, ISO, aperture, shutter, focal length, date)
  - Generate thumbnails (320px, 640px, 1280px variants)
  - Generate previews (1920px, 3840px variants for fast viewport rendering)
  - Compute perceptual hash for duplicate detection
  - Index into project database

#### FR-CAT-003: Collections & Smart Collections

- **Collections:** User-created virtual albums. A photo can belong to multiple collections.
- **Smart Collections:** Auto-populated based on rules (e.g., "ISO > 3200", "Color Label = Red", "Rating >= 4", "Lens = 85mm")
- Collection operations: Create, Rename, Delete, Reorder, Drag-to-organize

#### FR-CAT-004: Grid & Filmstrip Views

- **Grid View:** Configurable thumbnail size (small/medium/large), sortable by capture date, file name, rating, edit time
- **Filmstrip View:** Horizontal strip at bottom (desktop) or vertical strip (mobile), with active image highlighted
- Both views support multi-select (Ctrl/Cmd click, Shift range select, Ctrl+A)
- Virtual scrolling for catalogs up to 10,000 images

#### FR-CAT-005: Quick Compare & Survey Mode

- **Compare Mode:** Side-by-side or overlay comparison of 2–4 images
- **Survey Mode:** Pick best from a selection by clicking to eliminate until one remains

---

### 4.3 L2: Metadata & Organization (P0)

#### FR-META-001: Star Ratings

- 1–5 star rating system
- Keyboard shortcuts: 1–5 keys
- Touch: long-press context menu or swipe gesture
- Filter by rating in grid view

#### FR-META-002: Color Labels

- 5 color labels: Red, Yellow, Green, Blue, Purple
- Keyboard shortcuts: 6–0 or modifier + number
- Touch: tap-and-hold label selector
- Filter by color label

#### FR-META-003: Flags

- Pick (P), Reject (X), Unflag (U)
- Filter: Show flagged, show unflagged, show rejected, hide rejected
- Option to permanently delete rejected files from disk

#### FR-META-004: EXIF & Metadata Panel

- Display comprehensive EXIF: Camera, Lens, Focal Length, Aperture, Shutter, ISO, Date/Time, Dimensions, File Size, Color Space
- Editable metadata: Title, Caption, Keywords, Copyright, Location (GPS)
- Metadata search: Full-text search across all indexed metadata

#### FR-META-005: Keywording & Tagging

- Hierarchical keywords (e.g., "Location > Indonesia > Bali > Ubud")
- Auto-suggest from existing keywords
- Keyword sets (predefined groups for quick tagging)

---

### 4.4 L3: Develop / Editing Pipeline (P0)

All edits are **non-destructive**. The original RAW/JPEG file is never modified. Edit parameters are stored as instruction sets in the project database and optionally exported as XMP/JSON sidecars.

#### 4.4.1 L3.1: Light & Color Panel

| Control        | Range             | Description                                               |
| -------------- | ----------------- | --------------------------------------------------------- |
| **Exposure**   | -5.00 to +5.00 EV | Global brightness adjustment                              |
| **Contrast**   | -100 to +100      | S-curve contrast                                          |
| **Highlights** | -100 to +100      | Recovery of bright areas                                  |
| **Shadows**    | -100 to +100      | Lift of dark areas                                        |
| **Whites**     | -100 to +100      | White point adjustment                                    |
| **Blacks**     | -100 to +100      | Black point adjustment                                    |
| **Temp**       | 2000K to 50000K   | White balance temperature                                 |
| **Tint**       | -150 to +150      | White balance tint (magenta/green)                        |
| **Vibrance**   | -100 to +100      | Smart saturation (protects skin tones)                    |
| **Saturation** | -100 to +100      | Global saturation                                         |
| **Auto WB**    | Button            | One-click auto white balance using gray-world or AI model |

- **Histogram:** Interactive RGB + Luminance histogram with clipping indicators
- **Before/After:** Split-screen or toggle (\\ key) with smooth crossfade

#### 4.4.2 L3.2: Color Grading Panel

| Control                | Description                                                          |
| ---------------------- | -------------------------------------------------------------------- |
| **3-Way Color Wheels** | Shadows, Midtones, Highlights — each with Hue and Saturation control |
| **Luminance per Tone** | Independent brightness for Shadows, Midtones, Highlights             |
| **Blending**           | Balance slider to shift between shadow and highlight dominance       |
| **LUT Support**        | Import .cube and .3dl LUT files, adjustable intensity (0–100%)       |
| **Color Mixer (HSL)**  | Per-color Hue, Saturation, Luminance adjustments for 8 color ranges  |
| **B&W Mix**            | Convert to monochrome with per-color luminance control               |
| **Split Toning**       | Simplified shadow/highlight tint (legacy mode)                       |

#### 4.4.3 L3.3: Effects & Detail Panel

**Effects:**

| Control                | Range        | Description                      |
| ---------------------- | ------------ | -------------------------------- |
| **Clarity**            | -100 to +100 | Midtone contrast (texture pop)   |
| **Dehaze**             | -100 to +100 | Haze/fog removal or addition     |
| **Vignette Amount**    | -100 to +100 | Darken or brighten corners       |
| **Vignette Midpoint**  | 0 to 100     | Vignette center point            |
| **Vignette Feather**   | 0 to 100     | Vignette edge softness           |
| **Vignette Roundness** | -100 to +100 | Circular vs rectangular vignette |
| **Grain Amount**       | 0 to 100     | Film grain simulation            |
| **Grain Size**         | 0 to 100     | Grain particle size              |
| **Grain Roughness**    | 0 to 100     | Grain irregularity               |

**Detail:**

| Control                   | Range      | Description                                     |
| ------------------------- | ---------- | ----------------------------------------------- |
| **Sharpen Amount**        | 0 to 150   | Unsharp mask strength                           |
| **Sharpen Radius**        | 0.5 to 3.0 | Edge width affected                             |
| **Sharpen Detail**        | 0 to 100   | Threshold for fine vs coarse edges              |
| **Sharpen Masking**       | 0 to 100   | Edge mask to protect flat areas                 |
| **NR Luminance**          | 0 to 100   | Luminance noise reduction                       |
| **NR Luminance Detail**   | 0 to 100   | Preserve detail during luminance NR             |
| **NR Luminance Contrast** | 0 to 100   | Local contrast preservation                     |
| **NR Color**              | 0 to 100   | Chroma noise reduction                          |
| **NR Color Detail**       | 0 to 100   | Preserve color detail during chroma NR          |
| **AI Noise Reduction**    | Toggle     | Client-side AI model for advanced noise removal |
| **AI Super-Resolution**   | 1x, 2x, 4x | Client-side AI upscaling (ONNX model)           |

#### 4.4.4 L3.4: Optics & Geometry Panel

**Optics:**

| Control                     | Description                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Lens Profile Correction** | Auto-detect lens from EXIF, apply distortion, CA, vignetting correction from embedded or downloadable lens profiles |
| **Distortion**              | Manual override: -100 to +100                                                                                       |
| **Chromatic Aberration**    | Red/Cyan and Blue/Yellow fringe removal                                                                             |
| **Defringe**                | Purple and green fringe removal with amount and hue range                                                           |
| **Vignetting Correction**   | Amount and midpoint for lens vignette correction                                                                    |

**Geometry:**

| Control                 | Description                                                              |
| ----------------------- | ------------------------------------------------------------------------ |
| **Upright Auto**        | One-click auto-level using horizon detection or AI                       |
| **Upright Guided**      | Draw 2–4 guide lines for perspective correction                          |
| **Vertical**            | -100 to +100 perspective vertical correction                             |
| **Horizontal**          | -100 to +100 perspective horizontal correction                           |
| **Rotate**              | -45° to +45° free rotation                                               |
| **Aspect**              | -100 to +100 (squeeze/stretch)                                           |
| **Scale**               | 50% to 150% (post-crop zoom)                                             |
| **X Offset / Y Offset** | -100 to +100 (pan within crop)                                           |
| **Crop Tool**           | Free, fixed ratio (1:1, 4:5, 2:3, 16:9, 9:16, custom), angle, straighten |

#### 4.4.5 L3.5: Masking & Selection (P0–P1)

| Mask Type              | Description                                                                            | Priority |
| ---------------------- | -------------------------------------------------------------------------------------- | -------- |
| **AI Subject Mask**    | One-click, fully automatic segmentation of main subject (PicoDet-S + U²-Net)           | P0       |
| **AI Sky Mask**        | ~~One-click AI segmentation of sky~~ — dropped (removed in v1.1.0; was heuristic-only) | —        |
| **AI Background Mask** | One-click inverse of subject                                                           | P0       |
| **Brush Mask**         | Freehand brush with size, feather, flow, density                                       | P0       |
| **Linear Gradient**    | Fade in one direction                                                                  | P0       |
| **Radial Gradient**    | Circular/elliptical gradient with feather                                              | P0       |
| **Color Range**        | Select by color similarity with fuzziness                                              | P1       |
| **Luminance Range**    | Select by brightness range                                                             | P1       |
| **Depth Range**        | If depth map available in RAW                                                          | P2       |

- Masks are editable: Add, Subtract, Intersect
- Each mask can have independent adjustment settings (all Light & Color controls apply per-mask)
- Mask overlay visualization with color (red default, customizable)
- AI models run client-side via TensorFlow.js / ONNX Runtime Web

#### 4.4.6 L3.6: Healing & Clone (P1)

| Tool                       | Description                                                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Spot Removal (Healing)** | Content-aware healing brush. Sample source point, paint over blemish. Algorithm fills using surrounding texture. |
| **Clone Stamp**            | Direct pixel copy from source to destination with opacity and alignment options                                  |
| **Red Eye Removal**        | Auto-detect and correct red-eye in portraits                                                                     |

- Brush size: 1px to 500px
- Feather: 0–100%
- Opacity: 1–100%
- Healing algorithm runs in Web Worker with fallback to Canvas 2D

#### 4.4.7 L3.7: Crop & Transform (P0)

- **Crop Modes:** Free, Original, Custom ratio, Preset ratios (1:1, 4:5, 5:4, 2:3, 3:2, 16:9, 9:16, 21:9, 1:2.39)
- **Crop Overlay Guides:** Rule of thirds, golden ratio, diagonal, triangle, grid, center cross
- **Straighten Tool:** Drag along horizon line to auto-rotate
- **Flip:** Horizontal, Vertical
- **Angle:** -45° to +45° with 0.1° precision
- Constrain crop to image bounds or allow transparent/white fill

---

### 4.5 L4: Presets & Sync (P0)

#### FR-PRE-001: Preset Management

- Create preset from current edit settings
- Organize presets into folders/categories
- Preset preview thumbnail generated from current image
- Import/Export presets:
  - Native JSON format (full fidelity)
  - Lightroom .lrtemplate compatibility (import only, best effort)
  - Lightroom XMP sidecar compatibility (import only)
- Preset categories: User, Favorites, Built-in (Lumen defaults)

#### FR-PRE-002: Partial Presets

- Save partial settings (e.g., only Light panel, only Color Grading)
- Apply partial preset without overwriting other settings (optional)

#### FR-PRE-003: Sync Edits

- **Sync:** Copy all settings from active image to selected images
- **Auto-Sync:** Real-time application of edits to all selected images
- **Selective Sync:** Choose which panels/settings to sync
- **Match Total Exposures:** Auto-match exposure across images based on metering

---

### 4.6 L5: Export & Delivery (P0)

#### FR-EXP-001: Export Formats

| Format   | Bit Depth | Options                                        |
| -------- | --------- | ---------------------------------------------- |
| **JPEG** | 8-bit     | Quality 1–100, Progressive, Color Space        |
| **PNG**  | 8/16-bit  | Compression level, Transparency                |
| **TIFF** | 8/16-bit  | Compression (None/LZW/ZIP), Layers (flattened) |
| **DNG**  | Original  | Linear DNG with applied edits                  |

#### FR-EXP-002: Export Settings

- **Color Space:** sRGB, Adobe RGB (1998), Display P3
- **ICC Profile Embedding:** Yes/No
- **Resize:** Original, Long Edge, Short Edge, Width, Height, Megapixels
- **Resolution:** 72–600 PPI
- **Sharpen For:** Screen, Matte Paper, Glossy Paper (output sharpening)
- **Metadata:** All, Copyright Only, None
- **Watermark:** Text or image overlay with position, opacity, scale
- **File Naming:** Template system ({OriginalName}, {Sequence}, {Date}, custom text)
- **Output Location:** Same as source, Choose folder, Subfolder

#### FR-EXP-003: Batch Export

- Queue-based export system
- Progress indicator with ETA
- Background export via Web Worker
- Export presets (save common export configurations)

#### FR-EXP-004: Quick Export

- One-click export with last-used settings
- Keyboard shortcut: Ctrl/Cmd + Shift + E

---

### 4.7 L6: History, Snapshots & Versioning (P0)

#### FR-HIS-001: Edit History

- Linear history stack of every parameter change
- Visual history list with before/after thumbnails
- Click any history state to jump to that point
- History states labeled by action (e.g., "Exposure +0.50", "Applied Preset 'Warm Sunset'")
- Configurable history limit (default 200 states)

#### FR-HIS-002: Undo / Redo

- Undo: Ctrl/Cmd + Z
- Redo: Ctrl/Cmd + Shift + Z
- Multi-level undo (entire history stack)

#### FR-HIS-003: Snapshots

- Save named snapshots of edit state at any point
- Snapshots persist in project database
- Compare current edit against any snapshot
- Restore from snapshot

#### FR-HIS-004: Reset

- **Reset All:** Return to zeroed state
- **Reset Panel:** Reset only active panel
- **Reset Tool:** Reset only active tool
- **Reset Mask:** Clear all masks
- **Reset Crop:** Remove crop

---

### 4.8 L7: AI & Automation (P0–P1)

All AI features run **client-side** using TensorFlow.js and ONNX Runtime Web. No data sent to external servers.

#### FR-AI-001: Auto-Enhance

- One-click intelligent correction
- Adjusts: Exposure, Contrast, Highlights, Shadows, Whites, Blacks, Vibrance, Saturation, WB
- Uses lightweight CNN model (shipped: MobileNetV3-Small, ≈2.5MB fp16) for scene analysis — runs as "AI Refine" after the instant histogram heuristic
- Predicts 10 parameters (Exposure, Contrast, Highlights, Shadows, Whites, Blacks, Vibrance, Saturation, Temp, Tint); the model is trained on MIT-Adobe FiveK, see `training/auto-enhance-cnn/`

#### FR-AI-002: AI Masking

- **Subject Detection:** Detect a person (PicoDet-S), then segment that region with U²-Net (shipped; falls back to the whole photo when no person is found)
- **Background Detection:** Inverse of subject
- Models: ~15–30MB each, lazy-loaded on first use
- Mask refinement: Feather (brush + gradients). Expand/Contract/Smooth panel controls were removed in v1.1.0

#### FR-AI-003: Auto White Balance

- AI-based WB estimation using color constancy model
- Fallback to gray-world algorithm

#### FR-AI-004: AI Noise Reduction

- Specialized U-Net or diffusion-based denoising model
- Trained on common camera ISO ranges (800–25600)
- Adjustable strength (0–100%)
- Model size: ~20–40MB

#### FR-AI-005: AI Super-Resolution

- 2x and 4x upscaling using lightweight ESRGAN variant
- Best for moderate upscaling (up to 2x recommended for quality)
- Model size: ~10–20MB

#### FR-AI-006: Horizon Detection (Upright)

- Detect horizon line for auto-straighten
- Confidence score; manual override available

---

### 4.9 L8: System & PWA (P0)

#### FR-SYS-001: PWA Capabilities

- **Installable:** Add to Home Screen (iOS/Android) / Install as App (Desktop)
- **Offline Capability:** Full editing capability without network (AI models cached)
- **Service Worker:** Cache static assets, app shell
- **Push Notifications:** Export complete, batch operation complete (optional)

#### FR-SYS-002: File System Access

- Native File System Access API for persistent folder access
- Drag-and-drop file/folder import
- Save sidecar files directly to source folder
- Handle file system changes (file deleted externally → mark as missing)

#### FR-SYS-003: Keyboard Shortcuts

- Comprehensive shortcut system (customizable in future release)
- Default shortcuts matching Lightroom where possible (G for grid, D for develop, E for loupe, etc.)
- Context-aware shortcuts (different in Library vs Develop)

#### FR-SYS-004: Touch & Gesture Support

- **Pinch:** Zoom in/out on image
- **Two-finger rotate:** Rotate image view (not edit)
- **Pan:** Navigate zoomed image
- **Double-tap:** Fit to screen / 100% zoom toggle
- **Swipe:** Navigate prev/next image
- **Long-press:** Context menu
- **Edge swipe:** Open/close panels (mobile)

#### FR-SYS-005: Theme

- Light Mode, Dark Mode, System Preference
- Full UI coverage — no unstyled elements in either mode
- Smooth transition between themes

---

## 5. Non-Functional Requirements

### 5.1 Performance

| Metric                        | Target                          | Stretch |
| ----------------------------- | ------------------------------- | ------- |
| **First Contentful Paint**    | < 1.5s                          | < 1.0s  |
| **Time to Interactive**       | < 3.0s                          | < 2.0s  |
| **Thumbnail Generation**      | < 100ms per image               | < 50ms  |
| **Edit Parameter Response**   | < 16ms (60fps)                  | < 8ms   |
| **RAW Decode to Preview**     | < 2s (24MP)                     | < 1s    |
| **Catalog Load (10K images)** | < 3s                            | < 1.5s  |
| **Export Single Image**       | < 5s (24MP JPEG)                | < 2s    |
| **Memory Usage**              | < 2GB (desktop), < 1GB (mobile) | —       |
| **GPU Memory**                | < 1GB for WebGL textures        | —       |

### 5.2 Compatibility

| Platform                    | Minimum Requirement                |
| --------------------------- | ---------------------------------- |
| **Desktop Chrome**          | v120+ (File System Access, WebGPU) |
| **Desktop Edge**            | v120+                              |
| **Desktop Firefox**         | v121+ (WebGL fallback)             |
| **Desktop Safari**          | v17+ (macOS Sonoma)                |
| **Mobile Chrome (Android)** | v120+                              |
| **Mobile Safari (iOS)**     | iOS 17+ (Safari 17)                |
| **iPad Safari**             | iPadOS 17+                         |

### 5.3 Accessibility (A11y)

- WCAG 2.1 Level AA compliance
- Keyboard-navigable UI (Tab order, focus traps in modals)
- ARIA labels on all interactive elements
- Screen reader support for metadata panels
- Minimum touch target: 44×44px on mobile
- Color contrast ratio: 4.5:1 minimum (7:1 preferred)
- Respect `prefers-reduced-motion`

### 5.4 Security

- No external network requests for image processing
- AI models served from same origin or trusted CDN with SRI
- Content Security Policy (CSP) strict
- No user tracking, no analytics without explicit opt-in
- Database encryption at rest (optional, OPFS/IndexedDB)

### 5.5 Reliability

- Auto-save edit state every 5 seconds
- Database corruption recovery (backup snapshots)
- Graceful degradation: If WebGPU unavailable → WebGL → Canvas 2D
- Offline-first: All features work without network after initial load

---

## 6. Data Requirements & Persistence

### 6.1 Data Model

```typescript
// Project Database Schema (simplified)
interface ProjectDB {
  version: string
  createdAt: string
  updatedAt: string
  settings: ProjectSettings
  images: ImageRecord[]
  collections: Collection[]
  smartCollections: SmartCollection[]
  presets: Preset[]
  exportPresets: ExportPreset[]
}

interface ImageRecord {
  id: string // UUID v4
  fileName: string
  relativePath: string
  fileSize: number
  mimeType: string
  dimensions: { width: number; height: number }
  rawDimensions?: { width: number; height: number } // "-" for RAW
  captureDate: string
  importDate: string
  exif: ExifData
  rating: 0 | 1 | 2 | 3 | 4 | 5
  colorLabel: "none" | "red" | "yellow" | "green" | "blue" | "purple"
  flag: "none" | "pick" | "reject"
  keywords: string[]
  editSettings: EditSettings // Non-destructive edit stack
  masks: Mask[]
  snapshots: Snapshot[]
  history: HistoryState[]
  thumbnails: {
    sm: string // 320px data URL or blob URL
    md: string // 640px
    lg: string // 1280px
  }
  processed: boolean // Has been edited
}
```

### 6.2 Storage Strategy

| Data Type     | Storage                           | Format      | Size Estimate         |
| ------------- | --------------------------------- | ----------- | --------------------- |
| Project DB    | OPFS (Origin Private File System) | JSON        | ~5–20MB per 1K images |
| Thumbnails    | OPFS / IndexedDB                  | JPEG Blob   | ~50KB per image       |
| Previews      | OPFS / IndexedDB                  | JPEG Blob   | ~200KB per image      |
| Edit Settings | In DB                             | JSON        | ~2KB per image        |
| AI Models     | Cache Storage / OPFS              | ONNX / TFJS | ~100MB total          |
| Sidecar Files | User's File System                | XMP / JSON  | ~5KB per file         |

### 6.3 Backup & Export

- **Export Project:** Full project DB + sidecars as ZIP
- **Import Project:** Restore from ZIP
- **Auto-Backup:** Daily backup of DB to OPFS backup slot (keep last 7)

---

## 7. Constraints, Assumptions & Dependencies

### 7.1 Constraints

- **Browser Only:** Must run entirely in browser; no Electron, no native backend
- **No Cloud:** Cannot rely on cloud processing or storage
- **Mobile RAM:** Must function within 1GB RAM budget on mobile
- **File System Access API:** Limited to Chromium-based browsers on desktop; mobile uses traditional file picker with manual re-import

### 7.2 Assumptions

- Users have modern browsers with WebAssembly support
- Users accept PWA installation for best experience
- RAW files are accessible via file system (not cloud-only storage)
- AI models can be cached after first download (~100MB one-time)

### 7.3 Dependencies

- React 19 ecosystem stability
- WebGPU API stabilization in Safari/Firefox
- libraw-wasm or similar for RAW decoding
- ONNX Runtime Web for AI inference
- shadcn/ui component library maintenance

---

## 8. Success Metrics & KPIs

| Category        | Metric                                     | Target  |
| --------------- | ------------------------------------------ | ------- |
| **Performance** | Lighthouse Performance Score               | > 90    |
| **Usability**   | Task Completion Rate (first edit → export) | > 85%   |
| **Adoption**    | Daily Active Users (post-launch month 3)   | > 500   |
| **Retention**   | 7-day retention rate                       | > 40%   |
| **Quality**     | Crash-free session rate                    | > 99%   |
| **Community**   | GitHub Stars (month 6)                     | > 1,000 |
| **Efficiency**  | Median export time (24MP JPEG)             | < 3s    |

---

## 9. Release Roadmap & Phases

### Phase 1: MVP (Month 1–2) — "Foundation"

- Project creation and folder import
- Grid view with virtual scrolling
- Star ratings and color labels
- Basic Light & Color panel (Exposure, Contrast, Highlights, Shadows, Temp, Tint)
- Histogram and before/after
- Crop tool
- JPEG/PNG/TIFF export
- Non-destructive editing with JSON sidecar
- PWA installable

### Phase 2: Core Editing (Month 3–4) — "Develop"

- Full Light & Color panel
- Color Grading (3-way wheels, HSL, LUT)
- Effects (Clarity, Dehaze, Vignette, Grain)
- Detail (Sharpening, NR)
- Masking (Brush, Linear, Radial)
- Healing / Clone stamp
- Presets (create, apply, export JSON)
- History and Snapshots
- Sync edits

### Phase 3: RAW & AI (Month 5–6) — "Intelligence"

- Full RAW format support via WASM decoder
- AI Auto-Enhance
- AI Subject/Background masking (Sky dropped)
- AI Noise Reduction
- AI Super-Resolution
- Auto Upright / Horizon detection
- Lens profile correction
- XMP sidecar compatibility

### Phase 4: Polish & Scale (Month 7–8) — "Production"

- Mobile-optimized touch editing
- Full dark/light theme coverage
- Keyboard shortcuts
- Performance optimization (WebGPU pipeline)
- 10K image catalog stress testing
- Accessibility audit
- Open source release
- Documentation site

---

## 10. Appendices

### Appendix A: Glossary

- **Catalog:** The database of all images in a project
- **Collection:** A virtual grouping of images
- **Edit Stack:** The ordered list of non-destructive adjustments
- **Loupe View:** 1:1 or fit-to-screen single image view
- **Mask:** A grayscale channel defining where an adjustment applies
- **OPFS:** Origin Private File System — browser-based file system
- **PWA:** Progressive Web App
- **Sidecar:** A separate file storing metadata/edits alongside the image
- **WASM:** WebAssembly

### Appendix B: Reference Applications

- Adobe Lightroom Classic (desktop workflow benchmark)
- Adobe Lightroom CC (cloud workflow reference)
- Capture One (color grading reference)
- Darktable (open source reference)
- RawTherapee (RAW processing reference)

### Appendix C: Supported RAW Formats Matrix

| Format        | Extension | Priority | Notes                      |
| ------------- | --------- | -------- | -------------------------- |
| Canon RAW     | CR2, CR3  | P0       | CR3 requires newer decoder |
| Nikon RAW     | NEF, NRW  | P0       |                            |
| Sony RAW      | ARW       | P0       |                            |
| Fujifilm RAW  | RAF       | P0       | X-Trans sensor pattern     |
| Olympus RAW   | ORF       | P1       |                            |
| Panasonic RAW | RW2       | P1       |                            |
| Adobe DNG     | DNG       | P0       | Universal container        |
| Pentax RAW    | PEF       | P2       |                            |
| Leica RAW     | RWL, DNG  | P2       |                            |
| Hasselblad    | 3FR, FFF  | P2       |                            |
| Phase One     | IIQ       | P2       |                            |

---

_End of Product Requirements Document_
