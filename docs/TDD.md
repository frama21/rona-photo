# Technical Design Document (TDD)

# LUMEN — Client-Side Photo Editor & Lightroom Alternative

**Version:** 1.0.0  
**Date:** July 2026  
**Status:** Draft  
**Author:** Engineering Team  
**Classification:** Internal / Open Source

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Technology Stack](#2-technology-stack)
3. [Project Structure (Feature Sliced Design)](#3-project-structure-feature-sliced-design)
4. [State Management Architecture](#4-state-management-architecture)
5. [Image Processing Pipeline](#5-image-processing-pipeline)
6. [Storage & Persistence Layer](#6-storage--persistence-layer)
7. [RAW Decoding Architecture](#7-raw-decoding-architecture)
8. [AI / ML Integration](#8-ai--ml-integration)
9. [Performance & Optimization Strategy](#9-performance--optimization-strategy)
10. [Build, Bundle & Deployment](#10-build-bundle--deployment)
11. [Testing Strategy](#11-testing-strategy)
12. [Code Quality, Standards & Guidelines](#12-code-quality-standards--guidelines)
13. [Security Architecture](#13-security-architecture)
14. [Error Handling & Resilience](#14-error-handling--resilience)
15. [Appendices](#15-appendices)

---

## 1. Architecture Overview

### 1.1 High-Level Architecture

LUMEN follows a **modular, layered architecture** built on top of React 19 with strict separation of concerns. The application is organized using **Feature Sliced Design (FSD)** — a scalable frontend architecture methodology that enforces boundaries between business domains.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              PRESENTATION LAYER                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │   Pages     │  │  Widgets    │  │  Features   │  │   Shared UI Kit     │ │
│  │  (Routes)   │  │ (Composite) │  │  (Business) │  │  (shadcn/ui + ...)  │ │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────────────┘ │
├─────────────────────────────────────────────────────────────────────────────┤
│                              APPLICATION LAYER                               │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │  App Layer: Routing, Providers, Global Styles, Service Initialization │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────────────────────┤
│                              BUSINESS LOGIC LAYER                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │   Stores    │  │   Models    │  │   Services  │  │      Constants      │ │
│  │  (Zustand)  │  │  (Entities) │  │  (Use Cases)│  │   (Config/Enums)    │ │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────────────┘ │
├─────────────────────────────────────────────────────────────────────────────┤
│                              INFRASTRUCTURE LAYER                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │  Image Proc │  │   Storage   │  │    RAW      │  │       AI / ML       │ │
│  │  (WebGL/2D) │  │(OPFS/IDB)   │  │  (WASM)     │  │  (TF.js/ONNX)       │ │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────────────┘ │
├─────────────────────────────────────────────────────────────────────────────┤
│                              BROWSER APIs                                    │
│  File System Access API │ Web Workers │ WebGL/WebGPU │ WebAssembly │ Cache API │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 Architectural Principles

1. **Single Responsibility:** Each module has one reason to change
2. **Dependency Inversion:** Business logic depends on abstractions, not concrete implementations
3. **Immutability:** All state changes produce new references (enables React optimization)
4. **Lazy Loading:** AI models, heavy components, and optional features loaded on-demand
5. **Progressive Enhancement:** Core features work everywhere; advanced features enhance capable browsers

### 1.3 Data Flow

```
User Action → UI Event Handler → Store Action → Service Layer →
→ Side Effect (Worker/Async) → Store Update → UI Re-render
```

- **Unidirectional data flow** enforced throughout
- All async operations (image processing, export, AI) dispatched through services
- Services communicate results back to stores via callbacks or event bus
- No direct component-to-component communication; all through stores

---

## 2. Technology Stack

### 2.1 Core Framework & Runtime

| Category            | Technology | Version | Purpose                                      |
| ------------------- | ---------- | ------- | -------------------------------------------- |
| **Framework**       | React      | 19.x    | UI library with concurrent features          |
| **Language**        | TypeScript | 5.5+    | Type safety, intellisense, refactoring       |
| **Bundler**         | Vite       | 6.x     | Fast dev server, optimized production builds |
| **Package Manager** | pnpm       | 9.x     | Disk efficient, strict dependency resolution |

### 2.2 Styling & UI

| Category           | Technology              | Version | Purpose                                      |
| ------------------ | ----------------------- | ------- | -------------------------------------------- |
| **CSS Framework**  | Tailwind CSS            | 4.x     | Utility-first styling                        |
| **UI Components**  | shadcn/ui               | latest  | Accessible, composable component primitives  |
| **Animation**      | Framer Motion           | 11.x    | Gestures, layout animations, AnimatePresence |
| **Icons**          | Lucide React            | latest  | Consistent iconography                       |
| **Virtualization** | @tanstack/react-virtual | latest  | Virtual scrolling for large catalogs         |

### 2.3 State Management

| Category         | Technology         | Version  | Purpose                                  |
| ---------------- | ------------------ | -------- | ---------------------------------------- |
| **Global Store** | Zustand            | 5.x      | Lightweight, hook-based state management |
| **Immutability** | Immer              | 10.x     | Immutable updates via mutable syntax     |
| **Persistence**  | zustand/middleware | built-in | Store hydration/dehydration              |

### 2.4 Image Processing

| Category              | Technology                      | Version | Purpose                               |
| --------------------- | ------------------------------- | ------- | ------------------------------------- |
| **RAW Decoding**      | libraw-wasm                     | latest  | Browser-side RAW to bitmap conversion |
| **EXIF Extraction**   | exifreader                      | latest  | Metadata extraction from JPEG/RAW     |
| **Canvas Processing** | Native Canvas 2D                | —       | Fallback image manipulation           |
| **GPU Processing**    | WebGL 2.0 / WebGPU              | —       | High-performance pixel shaders        |
| **Color Management**  | Little-CMS WASM                 | latest  | ICC profile application               |
| **Image Export**      | canvas.toBlob / OffscreenCanvas | —       | Format encoding                       |

### 2.5 AI / Machine Learning

| Category         | Technology                                     | Version | Purpose                                                                              |
| ---------------- | ---------------------------------------------- | ------- | ------------------------------------------------------------------------------------ |
| **Runtime**      | ONNX Runtime Web                               | 1.18+   | Cross-platform ML inference                                                          |
| **Alternative**  | TensorFlow.js                                  | 4.x     | Fallback / custom model support                                                      |
| **Models**       | ONNX / TFJS format                             | —       | Pre-trained client-side models                                                       |
| **Segmentation** | PicoDet-S + U²-Net (u2netp)                    | ONNX    | AI masking (subject, background) — shipped                                           |
| **Enhancement**  | MobileNetV3-Small regressor (trained on FiveK) | ONNX    | Auto-enhance "AI Refine" (10 Light/Color params) — shipped; Auto-WB stays gray-world |
| **Denoising**    | 1xDeNoise RealPLKSR (+ Real-ESRGAN super-res)  | ONNX    | AI noise reduction / super-resolution — shipped                                      |
| **Super-Res**    | Real-ESRGAN lite                               | ONNX    | 2x/4x upscaling                                                                      |

### 2.6 Storage & Persistence

| Category          | Technology                        | Purpose                       |
| ----------------- | --------------------------------- | ----------------------------- |
| **Primary DB**    | OPFS (Origin Private File System) | Fast, structured file storage |
| **Fallback DB**   | IndexedDB (idb-keyval)            | Cross-browser compatibility   |
| **Cache**         | Cache API + Service Worker        | Static assets, AI models      |
| **Serialization** | native JSON                       | Project database format       |

### 2.7 Development Tools

| Category          | Technology                | Purpose                           |
| ----------------- | ------------------------- | --------------------------------- |
| **Linting**       | ESLint 9 (Flat Config)    | Code quality, import order, a11y  |
| **Formatting**    | Prettier 3.x              | Consistent code style             |
| **Type Checking** | TypeScript (tsc --noEmit) | Compile-time safety               |
| **Git Hooks**     | lefthook                  | Pre-commit linting and type-check |
| **Testing**       | Vitest                    | Unit and integration tests        |
| **E2E Testing**   | Playwright                | Browser automation tests          |

### 2.8 PWA & Offline

| Category           | Technology                    | Purpose                          |
| ------------------ | ----------------------------- | -------------------------------- |
| **Service Worker** | Workbox (via vite-plugin-pwa) | Offline caching, background sync |
| **Manifest**       | Web App Manifest              | Installable PWA                  |
| **Notifications**  | Web Push API                  | Export complete notifications    |

---

## 3. Project Structure (Feature Sliced Design)

### 3.1 FSD Layer Hierarchy

```
src/
├── app/                    # Application initialization layer
│   ├── providers/          # React context providers composition
│   ├── styles/             # Global CSS, Tailwind imports, CSS variables
│   ├── routes/             # Route definitions (React Router / TanStack Router)
│   ├── store/              # Global store initialization
│   ├── workers/            # Web Worker registration
│   ├── init.ts             # Application bootstrap
│   └── App.tsx             # Root component
│
├── pages/                  # Route-level pages (thin, compose features)
│   ├── library/
│   │   ├── ui/
│   │   │   └── LibraryPage.tsx
│   │   └── index.ts
│   ├── develop/
│   │   ├── ui/
│   │   │   └── DevelopPage.tsx
│   │   └── index.ts
│   ├── compare/
│   ├── export/
│   └── settings/
│
├── widgets/                # Composite components (page sections)
│   ├── image-grid/
│   ├── filmstrip/
│   ├── top-navbar/
│   ├── side-toolbar/
│   ├── adjustment-panel/
│   ├── histogram/
│   ├── metadata-panel/
│   └── bottom-status-bar/
│
├── features/               # Business feature modules (isolated, reusable)
│   ├── catalog/
│   │   ├── model/
│   │   │   ├── types.ts
│   │   │   └── catalog.schema.ts
│   │   ├── api/
│   │   │   ├── import-images.ts
│   │   │   ├── create-collection.ts
│   │   │   └── index.ts
│   │   ├── lib/
│   │   │   ├── use-catalog.ts
│   │   │   └── catalog-utils.ts
│   │   └── ui/
│   │       ├── ImportButton.tsx
│   │       └── CollectionList.tsx
│   │
│   ├── image-processing/
│   │   ├── model/
│   │   ├── api/
│   │   │   ├── apply-adjustments.ts
│   │   │   ├── render-preview.ts
│   │   │   └── export-image.ts
│   │   ├── lib/
│   │   │   ├── use-image-pipeline.ts
│   │   │   ├── adjustment-engine.ts
│   │   │   └── color-space.ts
│   │   └── ui/
│   │       ├── AdjustmentSlider.tsx
│   │       └── Histogram.tsx
│   │
│   ├── masking/
│   ├── presets/
│   ├── export/
│   ├── history/
│   ├── ai-enhance/
│   ├── rating-labeling/
│   └── crop-transform/
│
├── entities/               # Business entities (data models)
│   ├── image/
│   │   ├── model/
│   │   │   ├── types.ts
│   │   │   └── image.schema.ts
│   │   └── lib/
│   │       └── image-helpers.ts
│   ├── project/
│   ├── adjustment/
│   ├── mask/
│   └── preset/
│
├── shared/                 # Shared infrastructure
│   ├── ui/                 # Design system (shadcn/ui + custom)
│   │   ├── button/
│   │   ├── slider/
│   │   ├── dialog/
│   │   ├── tooltip/
│   │   ├── color-picker/
│   │   └── ...
│   ├── lib/                # Pure utility functions
│   │   ├── cn.ts           # clsx + tailwind-merge
│   │   ├── math.ts
│   │   ├── color.ts
│   │   ├── debounce.ts
│   │   └── assert.ts
│   ├── api/                # Low-level API clients
│   │   ├── opfs-client.ts
│   │   ├── indexeddb-client.ts
│   │   ├── filesystem-api.ts
│   │   └── worker-pool.ts
│   ├── config/             # App configuration
│   │   ├── constants.ts
│   │   ├── breakpoints.ts
│   │   └── shortcuts.ts
│   ├── types/              # Global TypeScript types
│   └── assets/             # Static assets (fonts, images)
│
└── helpers/                # Cross-cutting helpers (not tied to features)
    ├── image-decoders/
    ├── color-management/
    ├── exif-parser/
    └── file-utils/
```

### 3.2 FSD Import Rules

```
app → pages, widgets, features, entities, shared
pages → widgets, features, entities, shared
widgets → features, entities, shared
features → entities, shared
entities → shared
shared → shared only (no upward imports)
```

**Enforcement:** ESLint `no-restricted-imports` rule with custom boundaries.

### 3.3 Module Public API Pattern

Every feature/entity/widget exposes only its public API via `index.ts`:

```typescript
// features/catalog/index.ts
export { ImportButton } from "./ui/ImportButton"
export { CollectionList } from "./ui/CollectionList"
export { useCatalog } from "./lib/use-catalog"
export type { CatalogState } from "./model/types"
// Internal modules are NOT exported
```

---

## 4. State Management Architecture

### 4.1 Store Hierarchy

Using **Zustand** with slice pattern for modular stores:

```typescript
// stores/index.ts
import { create } from "zustand"
import { immer } from "zustand/middleware/immer"
import { devtools, persist } from "zustand/middleware"

interface AppStore {
  catalog: CatalogSlice
  editor: EditorSlice
  ui: UISlice
  status: StatusSlice
}

export const useAppStore = create<AppStore>()(
  devtools(
    immer(
      persist(
        (set, get, api) => ({
          catalog: createCatalogSlice(set, get, api),
          editor: createEditorSlice(set, get, api),
          ui: createUISlice(set, get, api),
          status: createStatusSlice(set, get, api)
        }),
        {
          name: "lumen-store",
          partialize: state => ({ ui: state.ui })
        }
      )
    )
  )
)
```

### 4.2 Store Slices

#### Catalog Slice

```typescript
interface CatalogSlice {
  project: Project | null
  images: ImageRecord[]
  collections: Collection[]
  selectedImageIds: string[]
  activeImageId: string | null
  filter: FilterState
  sort: SortState
  view: "grid" | "loupe" | "compare"

  importImages: (files: File[]) => Promise<void>
  selectImage: (id: string) => void
  toggleSelection: (id: string) => void
  setRating: (ids: string[], rating: number) => void
  setColorLabel: (ids: string[], label: ColorLabel) => void
  createCollection: (name: string) => void
  addToCollection: (imageIds: string[], collectionId: string) => void
  setFilter: (filter: Partial<FilterState>) => void
}
```

#### Editor Slice

```typescript
interface EditorSlice {
  activeImageId: string | null
  editSettings: EditSettings
  activePanel: PanelType
  activeTool: ToolType
  masks: Mask[]
  activeMaskId: string | null
  history: HistoryState[]
  historyIndex: number
  snapshots: Snapshot[]
  zoom: number
  pan: { x: number; y: number }
  beforeAfter: boolean

  setAdjustment: (panel: PanelType, param: string, value: number) => void
  addMask: (type: MaskType) => void
  updateMask: (id: string, updates: Partial<Mask>) => void
  deleteMask: (id: string) => void
  undo: () => void
  redo: () => void
  createSnapshot: (name: string) => void
  restoreSnapshot: (id: string) => void
  setZoom: (zoom: number) => void
  setPan: (pan: { x: number; y: number }) => void
  resetPanel: (panel: PanelType) => void
  resetAll: () => void
}
```

#### UI Slice

```typescript
interface UISlice {
  theme: "light" | "dark"
  sidebarOpen: boolean
  panelOpen: boolean
  panelWidth: number
  filmstripHeight: number
  mobileBottomSheet: "none" | "tools" | "presets" | "export"
  toastQueue: Toast[]
  modalStack: Modal[]

  setTheme: (theme: UISlice["theme"]) => void
  toggleSidebar: () => void
  togglePanel: () => void
  setMobileBottomSheet: (sheet: UISlice["mobileBottomSheet"]) => void
  showToast: (toast: Omit<Toast, "id">) => void
  dismissToast: (id: string) => void
}
```

#### Status Slice

```typescript
interface StatusSlice {
  operations: Operation[]
  globalStatus: "idle" | "loading" | "processing" | "saving" | "error"
  dbSaveStatus: "idle" | "saving" | "saved" | "error"

  startOperation: (id: string, label: string) => void
  updateOperation: (id: string, progress: number) => void
  completeOperation: (id: string) => void
  failOperation: (id: string, error: string) => void
  setDbSaveStatus: (status: StatusSlice["dbSaveStatus"]) => void
}
```

### 4.3 Store Persistence Strategy

| Store Slice    | Persistence Target | Trigger            | Strategy                           |
| -------------- | ------------------ | ------------------ | ---------------------------------- |
| UI Preferences | localStorage       | On change          | Debounced 500ms                    |
| Edit Settings  | OPFS (project DB)  | On change          | Debounced 1000ms + on beforeunload |
| Catalog Index  | OPFS (project DB)  | On import/organize | Immediate + batch                  |
| History        | OPFS (project DB)  | On history change  | Debounced 500ms                    |
| Snapshots      | OPFS (project DB)  | On create/restore  | Immediate                          |
| Status         | In-memory only     | —                  | —                                  |

---

## 5. Image Processing Pipeline

### 5.1 Pipeline Architecture

The image processing pipeline follows a **node-based compositor pattern** where each adjustment is a node in a directed acyclic graph (DAG).

```
RAW Buffer → Decode → Linear RGB (16/32-bit)
    │
    ├── White Balance → Exposure → Contrast → Tone Curve
    │
    ├── HSL / Color Mixer → Color Grading (3-Wheel)
    │
    ├── Effects (Clarity/Dehaze) → Detail (Sharpen/NR)
    │
    ├── Optics (Lens/Distort) → Geometry (Crop/Rotate)
    │
    ├── Mask Overlay → Vignette / Grain
    │
    └── Output Transform → Color Space → Export
```

### 5.2 Rendering Strategy

#### Preview Rendering (Interactive)

- **Resolution:** 1920px long edge (configurable)
- **Bit Depth:** 8-bit per channel (sRGB)
- **Pipeline:** WebGL 2.0 fragment shaders
- **Update Frequency:** Real-time (on slider drag)
- **Latency Target:** < 16ms per frame

#### Export Rendering (Final)

- **Resolution:** Full native resolution
- **Bit Depth:** 16-bit per channel (linear)
- **Pipeline:** WebGL 2.0 / WebGPU compute shaders
- **Color Space:** sRGB, Adobe RGB, or Display P3 with ICC embedding
- **Processing:** Multi-pass in Web Worker to prevent UI blocking

### 5.3 WebGL Shader System

```typescript
// shared/api/webgl-pipeline.ts
interface ShaderNode {
  id: string
  vertexShader: string
  fragmentShader: string
  uniforms: Record<string, WebGLUniformLocation>
  textures: Record<string, WebGLTexture>
  framebuffer: WebGLFramebuffer
}

interface PipelineContext {
  gl: WebGL2RenderingContext
  width: number
  height: number
  nodes: ShaderNode[]
  outputTexture: WebGLTexture
}

class ImagePipeline {
  private ctx: PipelineContext
  private programCache: Map<string, WebGLProgram>

  constructor(canvas: OffscreenCanvas | HTMLCanvasElement) {
    // Initialize WebGL2 context with float texture support
  }

  buildPipeline(settings: EditSettings, masks: Mask[]): void {
    // Compile shader chain based on active adjustments
    // Skip nodes with default values (optimization)
  }

  render(source: ImageBitmap | WebGLTexture): ImageBitmap {
    // Execute shader chain
    // Return rendered frame
  }

  export(settings: ExportSettings): Promise<Blob> {
    // Full-resolution multi-pass render
    // Encode to target format
  }
}
```

### 5.4 Adjustment Parameters Schema

```typescript
interface EditSettings {
  // Light
  exposure: number // -5.00 to +5.00
  contrast: number // -100 to +100
  highlights: number // -100 to +100
  shadows: number // -100 to +100
  whites: number // -100 to +100
  blacks: number // -100 to +100

  // Color
  temp: number // 2000 to 50000
  tint: number // -150 to +150
  vibrance: number // -100 to +100
  saturation: number // -100 to +100

  // Color Grading
  colorGrading: {
    shadows: { hue: number; sat: number; lum: number }
    midtones: { hue: number; sat: number; lum: number }
    highlights: { hue: number; sat: number; lum: number }
    blending: number
    balance: number
  }

  // HSL
  hsl: Record<ColorRange, { hue: number; sat: number; lum: number }>

  // Effects
  clarity: number
  dehaze: number
  vignette: {
    amount: number
    midpoint: number
    feather: number
    roundness: number
  }
  grain: {
    amount: number
    size: number
    roughness: number
  }

  // Detail
  sharpening: {
    amount: number
    radius: number
    detail: number
    masking: number
  }
  noiseReduction: {
    luminance: number
    luminanceDetail: number
    luminanceContrast: number
    color: number
    colorDetail: number
  }

  // Optics
  lensProfile: {
    enabled: boolean
    make: string
    model: string
    distortion: number
    caRed: number
    caBlue: number
    vignetteAmount: number
  }
  defringe: {
    enabled: boolean
    amount: number
    purpleHue: [number, number]
    greenHue: [number, number]
  }

  // Geometry
  geometry: {
    upright: "off" | "auto" | "level" | "vertical" | "full" | "guided"
    vertical: number
    horizontal: number
    rotate: number
    aspect: number
    scale: number
    xOffset: number
    yOffset: number
  }
  crop: {
    enabled: boolean
    aspectRatio: "original" | "free" | "1:1" | "4:5" | "2:3" | "16:9" | "custom"
    customRatio: [number, number]
    angle: number
    constrainToImage: boolean
    rect: { x: number; y: number; width: number; height: number }
  }

  // AI
  aiEnhance: boolean
  aiNoiseReduction: { enabled: boolean; strength: number }
  aiSuperResolution: { enabled: boolean; scale: 1 | 2 | 4 }

  // LUT
  lut: {
    enabled: boolean
    fileName: string | null
    intensity: number
  }
}
```

---

## 6. Storage & Persistence Layer

### 6.1 Dual Storage Strategy

```
User FS (Pickers) → Sidecar .xmp + Original RAW/JPG
    │
    │ File System Access API
    ▼
OPFS (Origin Private File System)
  ├── project-db.json
  ├── thumbnails/320/, /640/, /1280/
  └── previews/1920/, /3840/
    │
    │ Fallback: IndexedDB
    ▼
IndexedDB
  ├── projects store
  ├── images store
  └── assets store
```

### 6.2 OPFS Service

```typescript
// shared/api/opfs-client.ts
export class OPFSClient {
  private root: FileSystemDirectoryHandle

  async initialize(): Promise<void> {
    this.root = await navigator.storage.getDirectory()
  }

  async writeProjectDB(projectId: string, data: ProjectDB): Promise<void> {
    const dir = await this.root.getDirectoryHandle(projectId, { create: true })
    const file = await dir.getFileHandle("project-db.json", { create: true })
    const writable = await file.createWritable()
    await writable.write(JSON.stringify(data))
    await writable.close()
  }

  async readProjectDB(projectId: string): Promise<ProjectDB | null> {
    try {
      const dir = await this.root.getDirectoryHandle(projectId)
      const file = await dir.getFileHandle("project-db.json")
      const blob = await file.getFile()
      const text = await blob.text()
      return JSON.parse(text) as ProjectDB
    } catch {
      return null
    }
  }

  async writeThumbnail(projectId: string, imageId: string, size: "sm" | "md" | "lg", blob: Blob): Promise<void> {
    const dir = await this.root.getDirectoryHandle(projectId, { create: true })
    const thumbsDir = await dir.getDirectoryHandle("thumbnails", { create: true })
    const sizeDir = await thumbsDir.getDirectoryHandle(size, { create: true })
    const file = await sizeDir.getFileHandle(`${imageId}.jpg`, { create: true })
    const writable = await file.createWritable()
    await writable.write(blob)
    await writable.close()
  }

  async getThumbnailUrl(projectId: string, imageId: string, size: "sm" | "md" | "lg"): Promise<string> {
    const dir = await this.root.getDirectoryHandle(projectId)
    const thumbsDir = await dir.getDirectoryHandle("thumbnails")
    const sizeDir = await thumbsDir.getDirectoryHandle(size)
    const file = await sizeDir.getFileHandle(`${imageId}.jpg`)
    const blob = await file.getFile()
    return URL.createObjectURL(blob)
  }

  // Atomic write with backup
  async atomicWrite<T>(path: string, data: T): Promise<void> {
    const tempPath = `${path}.tmp`
    const backupPath = `${path}.bak`

    await this.writeFile(tempPath, JSON.stringify(data))

    try {
      const existing = await this.readFile(path)
      await this.writeFile(backupPath, existing)
    } catch {
      /* no existing file */
    }

    await this.rename(tempPath, path)
  }
}
```

### 6.3 Database Sync Strategy

```typescript
// features/catalog/api/db-sync.ts
export class DBSyncService {
  private opfs: OPFSClient
  private pendingWrites: Map<string, NodeJS.Timeout> = new Map()

  constructor(opfs: OPFSClient) {
    this.opfs = opfs
  }

  queueWrite(projectId: string, data: ProjectDB, immediate = false): void {
    const key = `write:${projectId}`

    if (this.pendingWrites.has(key)) {
      clearTimeout(this.pendingWrites.get(key)!)
    }

    const execute = async () => {
      this.pendingWrites.delete(key)
      await this.opfs.atomicWrite(`/${projectId}/project-db.json`, data)
      statusStore.getState().setDbSaveStatus("saved")
    }

    if (immediate) {
      execute()
    } else {
      statusStore.getState().setDbSaveStatus("saving")
      const timeout = setTimeout(execute, 1000)
      this.pendingWrites.set(key, timeout)
    }
  }

  async flush(): Promise<void> {
    for (const timeout of this.pendingWrites.values()) {
      clearTimeout(timeout)
    }
    this.pendingWrites.clear()
  }
}
```

---

## 7. RAW Decoding Architecture

### 7.1 RAW Processing Flow

```
RAW File (CR3/NEF/ARW/RAF/DNG...)
    │
    ▼
libraw-wasm (WebAssembly)
  ├── Parser (Headers)
  ├── Demosaic (CFA interpolation)
  ├── Color Conversion (Camera→XYZ→sRGB)
  └── Output (16-bit linear RGB)
    │
    ├── Thumbnail Generator (320/640/1280px) → OPFS
    ├── Preview Generator (1920/3840px) → OPFS
    └── Full Resolution Buffer → WebGL Texture
```

### 7.2 RAW Decoder Service

```typescript
// helpers/image-decoders/raw-decoder.ts
export class RAWDecoderService {
  private worker: Worker

  constructor() {
    this.worker = new Worker(new URL("./raw-decoder.worker.ts", import.meta.url), { type: "module" })
  }

  async decode(file: File, options: DecodeOptions = {}): Promise<DecodeResult> {
    const buffer = await file.arrayBuffer()

    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID()

      const handler = (e: MessageEvent) => {
        if (e.data.id === id) {
          this.worker.removeEventListener("message", handler)
          if (e.data.error) reject(new Error(e.data.error))
          else resolve(e.data.result)
        }
      }

      this.worker.addEventListener("message", handler)
      this.worker.postMessage({ id, type: "decode", buffer, fileName: file.name, options }, [buffer])
    })
  }
}

// Web Worker
// helpers/image-decoders/raw-decoder.worker.ts
self.addEventListener("message", async e => {
  const { id, buffer, fileName, options } = e.data

  try {
    const libraw = await import("libraw-wasm")
    const processor = await libraw.createProcessor()

    processor.openBuffer(new Uint8Array(buffer))
    processor.unpack()
    processor.dcrawProcess({
      use_auto_wb: options.autoWB ?? true,
      use_camera_wb: options.cameraWB ?? true,
      output_color: options.outputColor ?? 0,
      output_bps: options.bitDepth ?? 16,
      user_qual: options.quality ?? 3,
      half_size: options.halfSize ?? false,
      threshold: options.noiseReduction ?? 0
    })

    const imageBuffer = processor.getImageData()
    const metadata = processor.getMetadata()

    self.postMessage(
      {
        id,
        result: {
          width: metadata.width,
          height: metadata.height,
          bitDepth: metadata.bitDepth,
          colors: metadata.colors,
          buffer: imageBuffer,
          metadata: {
            camera: metadata.make + " " + metadata.model,
            lens: metadata.lens,
            iso: metadata.iso_speed,
            aperture: metadata.aperture,
            shutter: metadata.shutter,
            focalLength: metadata.focal_len,
            date: metadata.timestamp
          }
        }
      },
      [imageBuffer.buffer]
    )

    processor.recycle()
  } catch (error) {
    self.postMessage({ id, error: (error as Error).message })
  }
})
```

### 7.3 Thumbnail Generation Strategy

```typescript
// helpers/image-decoders/thumbnail-generator.ts
export class ThumbnailGenerator {
  private canvas: OffscreenCanvas
  private ctx: OffscreenCanvasRenderingContext2D

  constructor() {
    this.canvas = new OffscreenCanvas(1, 1)
    this.ctx = this.canvas.getContext("2d", {
      alpha: false,
      desynchronized: true
    })!
  }

  async generate(
    source: ImageBitmap | ImageData,
    sizes: Array<{ name: string; maxDimension: number }>
  ): Promise<Record<string, Blob>> {
    const results: Record<string, Blob> = {}

    for (const size of sizes) {
      const scale = Math.min(1, size.maxDimension / Math.max(source.width, source.height))

      const width = Math.round(source.width * scale)
      const height = Math.round(source.height * scale)

      this.canvas.width = width
      this.canvas.height = height

      this.ctx.imageSmoothingEnabled = true
      this.ctx.imageSmoothingQuality = "high"
      this.ctx.drawImage(source, 0, 0, width, height)

      const blob = await this.canvas.convertToBlob({
        type: "image/jpeg",
        quality: 0.85
      })

      results[size.name] = blob
    }

    return results
  }
}
```

---

## 8. AI / ML Integration

### 8.1 AI Runtime Architecture

```
ONNX Runtime Web (WebAssembly)
  ├── Auto-Enhance     ~2.5MB (CNN, fp16)
  ├── AI Masking       ~9MB   (PicoDet-S 4.6MB + U²-Net 4.4MB)
  ├── AI Denoise       ~29MB  (RealPLKSR)
  └── Super-Res        ~5MB   (Real-ESRGAN x4v3)
         │
         │ Lazy-loaded on first use
         ▼
Cache API / OPFS Model Storage
  Models cached after first download; available offline
```

### 8.2 AI Session Manager

```typescript
// features/ai-enhance/api/ai-session.ts
export class AISessionManager {
  private sessions: Map<string, ort.InferenceSession> = new Map()

  async loadModel(modelName: string): Promise<ort.InferenceSession> {
    if (this.sessions.has(modelName)) {
      return this.sessions.get(modelName)!
    }

    statusStore.getState().startOperation(`ai-load-${modelName}`, `Loading ${modelName} model...`)

    try {
      let modelBuffer = await this.getFromCache(modelName)

      if (!modelBuffer) {
        const response = await fetch(`/models/${modelName}.onnx`)
        modelBuffer = await response.arrayBuffer()
        await this.saveToCache(modelName, modelBuffer)
      }

      const session = await ort.InferenceSession.create(modelBuffer, {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all"
      })

      this.sessions.set(modelName, session)
      statusStore.getState().completeOperation(`ai-load-${modelName}`)

      return session
    } catch (error) {
      statusStore.getState().failOperation(`ai-load-${modelName}`, (error as Error).message)
      throw error
    }
  }

  async runInference(modelName: string, inputTensor: ort.Tensor, outputNames: string[]): Promise<ort.Tensor[]> {
    const session = await this.loadModel(modelName)
    const feeds: Record<string, ort.Tensor> = {}
    feeds[session.inputNames[0]] = inputTensor

    const results = await session.run(feeds)
    return outputNames.map(name => results[name])
  }

  dispose(modelName?: string): void {
    if (modelName) {
      this.sessions.get(modelName)?.release()
      this.sessions.delete(modelName)
    } else {
      for (const session of this.sessions.values()) {
        session.release()
      }
      this.sessions.clear()
    }
  }
}
```

### 8.3 AI Masking Implementation

Select Subject / Select Background are a **fully automatic two-stage pipeline** (no click on the photo): **PicoDet-S** (`picodet-s.onnx`) detects a person (COCO class 0, confidence > 0.5) and returns the best bounding box; **U²-Net** (`u2netp.onnx`) then segments that padded crop — or the whole photo when no person is found — into a **soft, continuous coverage map** (no hard cutoff). Background is the inverted map. Both models are Apache-2.0 and bundled in `public/models/`. (The original design assumed a single DeepLabV3 model, and an intermediate build used click-prompted TinySAM; Select Sky was dropped — it was never model-backed.)

```typescript
// features/masking/api/ai-mask.ts (abridged)
export async function generateSubjectMask(
  bitmap: ImageBitmap,
  existingCount: number,
  asBackground: boolean
): Promise<GeneratedMask> {
  // start a status operation, then:
  let canvas = await inferSubjectCanvas(bitmap) // PicoDet-S box -> U²-Net on the crop
  if (asBackground) canvas = invertCanvas(canvas)
  const ref = await saveMaskBitmap(canvas) // PNG in project storage ("masks" asset kind)
  const mask = buildMask(asBackground ? "ai-background" : "ai-subject", name, ref, existingCount)
  return { mask, bitmap: await createImageBitmap(canvas) } // uploaded as a GPU mask texture
}
```

### 8.4 Auto-Enhance CNN ("AI Refine")

`features/ai-enhance/lib/auto-enhance-cnn.ts` runs `auto-enhance-cnn.onnx` (MobileNetV3-Small, ≈2.5MB fp16) directly on `AISessionManager` primitives: the sampled bitmap is resized to a 224×224 square, converted to a `[0,1]` CHW float32 tensor (ImageNet normalisation is baked into the graph), and the graph returns 10 tanh outputs in `PARAM_ORDER` (exposure, contrast, highlights, shadows, whites, blacks, vibrance, saturation, temp, tint). `decodeAutoEnhanceCNNOutput` maps them to app units (symmetric scale, or a piecewise map around 5500K for temp) and clamps to each slider's range, dropping non-finite values. `computeAutoEnhanceCNN` returns `null` on any failure (HEAD probe for the model, inference error) so the instant histogram heuristic stands; `applyAutoEnhanceCNNResult` tweens the sliders over ~400 ms and commits one `"AI Refine"` history entry. It is invoked from the Light panel's Auto button after `computeAutoEnhance`. Training pipeline and rationale: `training/auto-enhance-cnn/` and [AUTO_ENHANCE_CNN_PROPOSAL.md](AUTO_ENHANCE_CNN_PROPOSAL.md).

---

## 9. Performance & Optimization Strategy

### 9.1 Rendering Optimizations

| Technique                      | Implementation                                    | Impact                            |
| ------------------------------ | ------------------------------------------------- | --------------------------------- |
| **Virtual Scrolling**          | @tanstack/react-virtual for grid/filmstrip        | Render 20 items instead of 10,000 |
| **Image Pooling**              | Reuse WebGL textures; don't allocate per frame    | Reduce GPU memory churn           |
| **Shader Caching**             | Compile programs once; cache uniform locations    | Reduce CPU overhead               |
| **Lazy Adjustment Evaluation** | Skip default-value nodes in shader chain          | Reduce GPU fill rate              |
| **Debounced Sliders**          | Update store immediately; render preview at 60fps | Smooth UX                         |
| **OffscreenCanvas**            | Render thumbnails/previews in workers             | Non-blocking main thread          |
| **RequestAnimationFrame**      | Batch preview updates to display refresh          | Prevent frame drops               |
| **Texture Streaming**          | Load full-res tiles on demand                     | Support 100MP+ images             |

### 9.2 Memory Management

```typescript
// shared/lib/memory-manager.ts
export class MemoryManager {
  private texturePool: WebGLTexture[] = []
  private maxPoolSize = 20
  private currentMemory = 0
  private maxMemory = 1024 * 1024 * 1024 // 1GB

  allocateTexture(gl: WebGL2RenderingContext, width: number, height: number): WebGLTexture {
    if (this.texturePool.length > 0) {
      return this.texturePool.pop()!
    }

    const texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null)

    this.currentMemory += width * height * 8

    if (this.currentMemory > this.maxMemory) {
      this.evictLRU()
    }

    return texture
  }

  releaseTexture(gl: WebGL2RenderingContext, texture: WebGLTexture): void {
    if (this.texturePool.length < this.maxPoolSize) {
      this.texturePool.push(texture)
    } else {
      gl.deleteTexture(texture)
    }
  }

  private evictLRU(): void {
    // Evict least recently used textures/previews
  }
}
```

### 9.3 Web Worker Strategy

```
Main Thread:
  UI Store (Zustand) │ Pipeline (WebGL) │ Export (Queue) │ Thumbnail Gen (OffscreenCanvas)
         │                  │                │                  │
         └──────────────────┴────────────────┴──────────────────┘
                              │
                  MessageChannel / Comlink
                              │
Worker Pool (4 workers):
  RAW Decoder (libraw) │ AI Infer (ONNX) │ Export (Encode) │ Thumbnail Gen (Resize/Compress)
```

---

## 10. Build, Bundle & Deployment

### 10.1 Vite Configuration

```typescript
// vite.config.ts
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import { VitePWA } from "vite-plugin-pwa"
import { resolve } from "path"

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        maximumFileSizeToCacheInBytes: 50 * 1024 * 1024
      },
      manifest: {
        name: "LUMEN Photo Editor",
        short_name: "LUMEN",
        description: "Professional client-side photo editor",
        theme_color: "#0f0f0f",
        background_color: "#0f0f0f",
        display: "standalone",
        orientation: "any",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
      "@app": resolve(__dirname, "./src/app"),
      "@pages": resolve(__dirname, "./src/pages"),
      "@widgets": resolve(__dirname, "./src/widgets"),
      "@features": resolve(__dirname, "./src/features"),
      "@entities": resolve(__dirname, "./src/entities"),
      "@shared": resolve(__dirname, "./src/shared"),
      "@helpers": resolve(__dirname, "./src/helpers")
    }
  },
  build: {
    target: "es2022",
    modulePreload: true,
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom"],
          "ui-vendor": ["framer-motion", "lucide-react"],
          state: ["zustand", "immer"],
          ai: ["onnxruntime-web"],
          raw: ["libraw-wasm"]
        }
      }
    },
    assetsInlineLimit: 4096
  },
  worker: {
    format: "es",
    rollupOptions: {
      output: {
        entryFileNames: "workers/[name]-[hash].js"
      }
    }
  },
  optimizeDeps: {
    exclude: ["libraw-wasm", "onnxruntime-web"],
    include: ["react", "react-dom", "zustand"]
  }
})
```

### 10.2 Deployment Targets

| Target               | Method                               | Notes                                                                                                                                                                                          |
| -------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Firebase Hosting** | `firebase deploy` (reference config) | `firebase.json` ships the full production security header set (COOP/COEP/CORP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, HSTS) — turnkey. See [SECURITY.md](SECURITY.md). |
| **Static Hosting**   | Vercel / Netlify / Cloudflare Pages  | SPA fallback routing required; mirror the `firebase.json` headers                                                                                                                              |
| **Self-Hosted**      | Nginx / Caddy                        | Serve `dist/` folder; configure COOP/COEP for WASM                                                                                                                                             |
| **GitHub Pages**     | GitHub Actions CI/CD                 | Free hosting for open source                                                                                                                                                                   |

### 10.3 COOP/COEP Headers (Required for WASM + SharedArrayBuffer)

```nginx
# nginx.conf
location / {
    add_header Cross-Origin-Opener-Policy "same-origin" always;
    add_header Cross-Origin-Embedder-Policy "require-corp" always;
    add_header Cross-Origin-Resource-Policy "cross-origin" always;
    try_files $uri $uri/ /index.html;
}
```

---

## 11. Testing Strategy

### 11.1 Testing Pyramid

```
        ┌─────────┐
        │   E2E   │  Playwright (critical paths)
        │   10%   │  Import → Edit → Export flow
        ├─────────┤
        │Integration│ Vitest + React Testing Library
        │   30%   │  Feature modules, store logic
        ├─────────┤
        │  Unit   │  Vitest (pure functions, utilities)
        │   60%   │  Math, color conversion, file utils
        └─────────┘
```

### 11.2 Test Categories

| Category        | Tool                   | Scope            | Examples                                            |
| --------------- | ---------------------- | ---------------- | --------------------------------------------------- |
| **Unit**        | Vitest                 | Pure functions   | Color space conversion, EXIF parsing, math helpers  |
| **Component**   | Vitest + RTL           | React components | Slider behavior, button states, modal accessibility |
| **Integration** | Vitest                 | Feature modules  | Import workflow, edit pipeline, export queue        |
| **E2E**         | Playwright             | Full user flows  | Import 100 images, apply preset, export batch       |
| **Visual**      | Chromatic / Playwright | UI regression    | Dark mode, responsive breakpoints                   |
| **Performance** | Lighthouse CI          | Load/Runtime     | FCP, TTI, memory usage                              |

### 11.3 Critical Test Scenarios

```typescript
// features/image-processing/api/__tests__/adjustment-engine.test.ts
describe("AdjustmentEngine", () => {
  it("should apply exposure correctly", () => {
    const input = new Float32Array([0.5, 0.5, 0.5])
    const result = applyExposure(input, 1.0)
    expect(result[0]).toBeCloseTo(1.0, 2)
  })
})

// e2e/tests/import-export.spec.ts
test("complete import to export workflow", async ({ page }) => {
  await page.goto("/")
  await page.getByTestId("import-button").click()
  await page.getByTestId("folder-picker").setInputFiles("./fixtures/wedding/")
  await expect(page.getByTestId("grid-image")).toHaveCount(50)
  await page.getByTestId("grid-image").first().click()
  await page.getByLabel("Exposure").fill("0.5")
  await page.getByTestId("export-button").click()
  await page.getByTestId("export-format").selectOption("jpeg")
  await page.getByTestId("start-export").click()
  await expect(page.getByTestId("export-complete")).toBeVisible()
})
```

---

## 12. Code Quality, Standards & Guidelines

### 12.1 ESLint Configuration

```javascript
// eslint.config.js
import js from "@eslint/js"
import ts from "typescript-eslint"
import react from "eslint-plugin-react"
import reactHooks from "eslint-plugin-react-hooks"
import jsxA11y from "eslint-plugin-jsx-a11y"
import importPlugin from "eslint-plugin-import"
import boundaries from "eslint-plugin-boundaries"

export default [
  js.configs.recommended,
  ...ts.configs.recommended,
  react.configs.flat.recommended,
  reactHooks.configs.recommended,
  jsxA11y.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: { import: importPlugin, boundaries },
    rules: {
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          rules: [
            { from: "app", allow: ["pages", "widgets", "features", "entities", "shared"] },
            { from: "pages", allow: ["widgets", "features", "entities", "shared"] },
            { from: "widgets", allow: ["features", "entities", "shared"] },
            { from: "features", allow: ["entities", "shared"] },
            { from: "entities", allow: ["shared"] },
            { from: "shared", allow: ["shared"] }
          ]
        }
      ],
      "no-console": ["warn", { allow: ["error", "warn"] }],
      "no-debugger": "error",
      "prefer-const": "error",
      "no-var": "error",
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
      "react-hooks/exhaustive-deps": "warn",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }]
    },
    settings: {
      "boundaries/elements": [
        { type: "app", pattern: "src/app" },
        { type: "pages", pattern: "src/pages" },
        { type: "widgets", pattern: "src/widgets" },
        { type: "features", pattern: "src/features" },
        { type: "entities", pattern: "src/entities" },
        { type: "shared", pattern: "src/shared" }
      ]
    }
  }
]
```

### 12.2 Prettier Configuration

```json
{
  "semi": true,
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "es5",
  "printWidth": 100,
  "arrowParens": "always",
  "endOfLine": "lf",
  "plugins": ["prettier-plugin-tailwindcss"]
}
```

### 12.3 Naming Conventions

| Type               | Convention                | Example                                      |
| ------------------ | ------------------------- | -------------------------------------------- |
| Components         | PascalCase                | `AdjustmentPanel`, `ImageGrid`               |
| Hooks              | camelCase, prefix `use`   | `useCatalog`, `useImagePipeline`             |
| Stores             | camelCase, suffix `Store` | `catalogStore`, `editorStore`                |
| Types/Interfaces   | PascalCase, descriptive   | `EditSettings`, `ImageRecord`                |
| Constants          | UPPER_SNAKE_CASE          | `MAX_CATALOG_SIZE`, `DEFAULT_EXPORT_QUALITY` |
| Files (components) | PascalCase                | `ImportButton.tsx`                           |
| Files (utils)      | camelCase                 | `color-utils.ts`                             |
| Files (tests)      | `.test.ts` suffix         | `adjustment-engine.test.ts`                  |

### 12.4 Component Patterns

```typescript
// features/image-processing/ui/AdjustmentSlider.tsx
import { memo, useCallback } from 'react';
import { Slider } from '@shared/ui/slider';
import { cn } from '@shared/lib/cn';

interface AdjustmentSliderProps {
  label: string;
  param: string;
  min: number;
  max: number;
  step: number;
  value: number;
  defaultValue?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export const AdjustmentSlider = memo(function AdjustmentSlider({
  label, param, min, max, step, value, defaultValue = 0,
  onChange, disabled = false,
}: AdjustmentSliderProps) {
  const handleReset = useCallback(() => {
    onChange(defaultValue);
  }, [onChange, defaultValue]);

  const isModified = value !== defaultValue;

  return (
    <div className="flex flex-col gap-1.5 py-2">
      <div className="flex items-center justify-between">
        <label htmlFor={`slider-${param}`} className="text-xs font-medium text-muted-foreground">
          {label}
        </label>
        <div className="flex items-center gap-2">
          <span className={cn("text-xs tabular-nums", isModified && "text-primary font-semibold")}>
            {value.toFixed(2)}
          </span>
          {isModified && (
            <button
              type="button"
              onClick={handleReset}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              aria-label={`Reset ${label}`}
            >
              Reset
            </button>
          )}
        </div>
      </div>
      <Slider
        id={`slider-${param}`}
        min={min} max={max} step={step}
        value={[value]} onValueChange={([v]) => onChange(v)}
        disabled={disabled}
        aria-label={`${label} adjustment`}
      />
    </div>
  );
});
```

### 12.5 File Size Budgets

| Chunk         | Max Size | Target |
| ------------- | -------- | ------ |
| Entry (index) | 200KB    | 150KB  |
| React Vendor  | 150KB    | 120KB  |
| UI Vendor     | 100KB    | 80KB   |
| State         | 50KB     | 30KB   |
| AI (lazy)     | 5MB      | 3MB    |
| RAW (lazy)    | 3MB      | 2MB    |

---

## 13. Security Architecture

### 13.1 Security Principles

| Principle              | Implementation                                |
| ---------------------- | --------------------------------------------- |
| **Zero Trust Network** | No image data ever leaves the client          |
| **CSP Strict**         | `default-src 'self'; script-src 'self';`      |
| **No Inline Scripts**  | All JS via external files                     |
| **WASM Integrity**     | Subresource Integrity (SRI) for WASM binaries |
| **No Cookies**         | Session-less application                      |
| **Local Only**         | No external API calls for core functionality  |

### 13.2 Content Security Policy

```
Content-Security-Policy:
  default-src 'self';
  script-src 'self' 'wasm-unsafe-eval';
  style-src 'self' 'unsafe-inline';
  img-src 'self' blob: data:;
  connect-src 'self';
  font-src 'self';
  worker-src 'self' blob:;
  manifest-src 'self';
```

---

## 14. Error Handling & Resilience

### 14.1 Error Categories

| Category           | Handling Strategy                           | User Impact                  |
| ------------------ | ------------------------------------------- | ---------------------------- |
| **Decode Error**   | Skip file, log to status, continue import   | File marked as "unsupported" |
| **GPU Error**      | Fallback to Canvas 2D                       | Slower but functional        |
| **Storage Error**  | Retry 3x, then fallback to IndexedDB        | Transparent to user          |
| **AI Model Error** | Disable AI feature, show manual alternative | Feature unavailable notice   |
| **Memory Error**   | Evict LRU cache, reduce preview quality     | Possible quality reduction   |
| **Export Error**   | Retry individual file, queue continues      | Partial export with report   |

### 14.2 Global Error Boundary

```typescript
// app/providers/ErrorBoundary.tsx
export class GlobalErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Global error:', error, info);
    // Log to status store for user-visible error reporting
    statusStore.getState().showToast({
      type: 'error',
      title: 'Something went wrong',
      description: error.message,
    });
  }

  render() {
    if (this.state.hasError) {
      return <ErrorFallback error={this.state.error} onReset={() => this.setState({ hasError: false })} />;
    }
    return this.props.children;
  }
}
```

---

## 15. Appendices

### Appendix A: Environment Variables

| Variable                | Description              | Default              |
| ----------------------- | ------------------------ | -------------------- |
| `VITE_APP_NAME`         | Application display name | "LUMEN"              |
| `VITE_APP_VERSION`      | Current version          | package.json version |
| `VITE_MODELS_BASE_URL`  | CDN base for AI models   | `/models/`           |
| `VITE_MAX_CATALOG_SIZE` | Max images per project   | 10000                |
| `VITE_ENABLE_AI`        | Enable AI features       | true                 |
| `VITE_ENABLE_WEBGPU`    | Prefer WebGPU over WebGL | false                |

### Appendix B: Browser Capability Matrix

| Feature                | Chrome 120+ | Firefox 121+ | Safari 17+ | Edge 120+ |
| ---------------------- | ----------- | ------------ | ---------- | --------- |
| File System Access API | Yes         | No           | No         | Yes       |
| OPFS                   | Yes         | Yes          | Yes        | Yes       |
| WebGL 2.0              | Yes         | Yes          | Yes        | Yes       |
| WebGPU                 | Yes         | Partial      | No         | Yes       |
| WebAssembly            | Yes         | Yes          | Yes        | Yes       |
| SharedArrayBuffer      | Yes*        | Yes*         | Yes*       | Yes*      |
| OffscreenCanvas        | Yes         | Yes          | Yes        | Yes       |
| Service Worker         | Yes         | Yes          | Yes        | Yes       |

*Requires COOP/COEP headers

### Appendix C: Package.json Dependencies

```json
{
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "zustand": "^5.0.0",
    "immer": "^10.0.0",
    "framer-motion": "^11.0.0",
    "lucide-react": "^0.400.0",
    "@tanstack/react-virtual": "^3.0.0",
    "onnxruntime-web": "^1.18.0",
    "libraw-wasm": "^0.1.0",
    "exifreader": "^4.0.0"
  },
  "devDependencies": {
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "typescript": "^5.5.0",
    "vite": "^6.0.0",
    "@vitejs/plugin-react": "^4.0.0",
    "vite-plugin-pwa": "^0.20.0",
    "tailwindcss": "^4.0.0",
    "@tailwindcss/vite": "^4.0.0",
    "eslint": "^9.0.0",
    "typescript-eslint": "^8.0.0",
    "eslint-plugin-react": "^7.0.0",
    "eslint-plugin-react-hooks": "^5.0.0",
    "eslint-plugin-jsx-a11y": "^6.0.0",
    "eslint-plugin-import": "^2.0.0",
    "eslint-plugin-boundaries": "^4.0.0",
    "prettier": "^3.0.0",
    "prettier-plugin-tailwindcss": "^0.6.0",
    "vitest": "^2.0.0",
    "@testing-library/react": "^16.0.0",
    "@testing-library/jest-dom": "^6.0.0",
    "playwright": "^1.45.0",
    "lefthook": "^1.0.0"
  }
}
```

---

_End of Technical Design Document_
