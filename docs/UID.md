# User Interface Design Document (UID)

# LUMEN — Client-Side Photo Editor & Lightroom Alternative

> **⚠️ Superseded (visual system):** The colour, typography, and motion in this
> document describe the original 1.0 look. The current visual identity is the
> **"Darkroom Instrument"** system in **[Design.md](Design.md)** — graphite +
> sodium-amber accent, self-hosted Space Grotesk / Inter / JetBrains Mono, and
> the "develop" motion language. The screen layouts and interaction specs below
> remain accurate; the token values and palette do not. See Design.md for the
> live tokens in [`src/app/styles/tokens.css`](../src/app/styles/tokens.css).

**Version:** 1.0.0  
**Date:** July 2026  
**Status:** Draft  
**Author:** Design & Engineering Team  
**Classification:** Internal / Open Source

---

## Table of Contents

1. [Design Philosophy & Principles](#1-design-philosophy--principles)
2. [Design System Overview](#2-design-system-overview)
3. [Color Palette](#3-color-palette)
4. [Typography](#4-typography)
5. [Layout Grid & Spacing](#5-layout-grid--spacing)
6. [Component Library](#6-component-library)
7. [Desktop UI Specifications](#7-desktop-ui-specifications)
8. [Mobile UI Specifications](#8-mobile-ui-specifications)
9. [Touch Gesture System](#9-touch-gesture-system)
10. [Animation & Motion](#10-animation--motion)
11. [Accessibility (A11y)](#11-accessibility-a11y)
12. [Icon System](#12-icon-system)
13. [Responsive Behavior Matrix](#13-responsive-behavior-matrix)
14. [Screen Specifications](#14-screen-specifications)
15. [Appendices](#15-appendices)

---

## 1. Design Philosophy & Principles

### 1.1 Core Philosophy

**"The photo is the hero."**

LUMEN's interface is designed to disappear — every pixel that is not the photograph or an essential control is minimized. The UI serves the creative process, never distracting from it.

### 1.2 Design Principles

| Principle                  | Description                                   | Implementation                                          |
| -------------------------- | --------------------------------------------- | ------------------------------------------------------- |
| **Content First**          | The image occupies maximum screen real estate | Minimal chrome, collapsible panels, full-bleed viewer   |
| **Progressive Disclosure** | Advanced controls hidden until needed         | Accordion panels, tool modes, contextual menus          |
| **Consistency**            | Same patterns across desktop and mobile       | Shared component library, identical interaction models  |
| **Feedback**               | Every action has visible response             | Loading states, toast notifications, smooth transitions |
| **Efficiency**             | Reduce clicks and movements                   | Keyboard shortcuts, gesture shortcuts, smart defaults   |
| **Accessibility**          | Usable by everyone                            | WCAG 2.1 AA, keyboard nav, screen reader support        |

### 1.3 Visual Language

- **Minimalist:** Clean lines, ample whitespace, no decorative elements
- **Modern:** Subtle shadows, rounded corners (8px standard), smooth curves
- **Professional:** Dense information display when needed, precision controls
- **Adaptive:** Seamless light/dark mode with system preference detection

---

## 2. Design System Overview

### 2.1 System Architecture

```
LUMEN Design System
├── Foundations
│   ├── Colors (Light / Dark)
│   ├── Typography (Inter + JetBrains Mono)
│   ├── Spacing (4px base grid)
│   ├── Shadows & Elevation
│   └── Border Radius
├── Components (shadcn/ui + Custom)
│   ├── Primitives (Button, Input, Slider, Checkbox)
│   ├── Composite (ColorWheel, Histogram, Filmstrip)
│   └── Layout (Panel, Splitter, BottomSheet)
├── Patterns
│   ├── Navigation (Sidebar, Tabs, Breadcrumbs)
│   ├── Feedback (Toast, Progress, Skeleton)
│   ├── Data Entry (Form, Slider Group, Color Picker)
│   └── Data Display (Grid, List, Metadata Table)
└── Tokens
    ├── CSS Custom Properties
    └── Tailwind Config Extensions
```

### 2.2 Design Tokens (CSS Variables)

```css
/* app/styles/tokens.css */
@layer base {
  :root {
    /* Base Colors */
    --background: 0 0% 100%;
    --foreground: 240 10% 3.9%;
    --card: 0 0% 100%;
    --card-foreground: 240 10% 3.9%;
    --popover: 0 0% 100%;
    --popover-foreground: 240 10% 3.9%;
    --primary: 240 5.9% 10%;
    --primary-foreground: 0 0% 98%;
    --secondary: 240 4.8% 95.9%;
    --secondary-foreground: 240 5.9% 10%;
    --muted: 240 4.8% 95.9%;
    --muted-foreground: 240 3.8% 46.1%;
    --accent: 240 4.8% 95.9%;
    --accent-foreground: 240 5.9% 10%;
    --destructive: 0 84.2% 60.2%;
    --destructive-foreground: 0 0% 98%;
    --border: 240 5.9% 90%;
    --input: 240 5.9% 90%;
    --ring: 240 5.9% 10%;
    --radius: 0.5rem;

    /* Lumen Custom Tokens */
    --canvas-bg: 0 0% 96%;
    --panel-bg: 0 0% 100%;
    --panel-border: 240 5.9% 90%;
    --toolbar-bg: 0 0% 100%;
    --image-bg: 0 0% 90%;
    --selection: 217 91% 60%;
    --rating-star: 45 93% 47%;
    --label-red: 0 84% 60%;
    --label-yellow: 45 93% 47%;
    --label-green: 142 71% 45%;
    --label-blue: 217 91% 60%;
    --label-purple: 270 50% 60%;

    /* Status Colors */
    --status-success: 142 71% 45%;
    --status-warning: 38 92% 50%;
    --status-error: 0 84% 60%;
    --status-info: 217 91% 60%;

    /* Spacing */
    --space-1: 0.25rem; /* 4px */
    --space-2: 0.5rem; /* 8px */
    --space-3: 0.75rem; /* 12px */
    --space-4: 1rem; /* 16px */
    --space-5: 1.25rem; /* 20px */
    --space-6: 1.5rem; /* 24px */
    --space-8: 2rem; /* 32px */
    --space-10: 2.5rem; /* 40px */
    --space-12: 3rem; /* 48px */

    /* Shadows */
    --shadow-sm: 0 1px 2px 0 rgb(0 0 0 / 0.05);
    --shadow-md: 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1);
    --shadow-lg: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1);
    --shadow-xl: 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1);
    --shadow-inner: inset 0 2px 4px 0 rgb(0 0 0 / 0.05);

    /* Z-Index Scale */
    --z-base: 0;
    --z-dropdown: 100;
    --z-sticky: 200;
    --z-fixed: 300;
    --z-modal-backdrop: 400;
    --z-modal: 500;
    --z-popover: 600;
    --z-tooltip: 700;
    --z-toast: 800;
    --z-max: 9999;
  }

  .dark {
    --background: 240 10% 3.9%;
    --foreground: 0 0% 98%;
    --card: 240 10% 3.9%;
    --card-foreground: 0 0% 98%;
    --popover: 240 10% 3.9%;
    --popover-foreground: 0 0% 98%;
    --primary: 0 0% 98%;
    --primary-foreground: 240 5.9% 10%;
    --secondary: 240 3.7% 15.9%;
    --secondary-foreground: 0 0% 98%;
    --muted: 240 3.7% 15.9%;
    --muted-foreground: 240 5% 64.9%;
    --accent: 240 3.7% 15.9%;
    --accent-foreground: 0 0% 98%;
    --destructive: 0 62.8% 30.6%;
    --destructive-foreground: 0 0% 98%;
    --border: 240 3.7% 15.9%;
    --input: 240 3.7% 15.9%;
    --ring: 240 4.9% 83.9%;

    --canvas-bg: 240 10% 6%;
    --panel-bg: 240 10% 8%;
    --panel-border: 240 3.7% 15.9%;
    --toolbar-bg: 240 10% 8%;
    --image-bg: 240 10% 12%;
  }
}
```

---

## 3. Color Palette

### 3.1 Semantic Colors

| Token                | Light Mode | Dark Mode | Usage                          |
| -------------------- | ---------- | --------- | ------------------------------ |
| `--background`       | `#ffffff`  | `#0a0a0a` | App background                 |
| `--foreground`       | `#171717`  | `#fafafa` | Primary text                   |
| `--muted`            | `#f5f5f5`  | `#262626` | Secondary backgrounds          |
| `--muted-foreground` | `#737373`  | `#a3a3a3` | Secondary text                 |
| `--primary`          | `#171717`  | `#fafafa` | Primary buttons, active states |
| `--secondary`        | `#f5f5f5`  | `#262626` | Secondary buttons              |
| `--accent`           | `#f5f5f5`  | `#262626` | Hover states, highlights       |
| `--border`           | `#e5e5e5`  | `#262626` | Dividers, borders              |
| `--ring`             | `#171717`  | `#d4d4d4` | Focus rings                    |

### 3.2 Functional Colors

| Token          | Light     | Dark      | Usage                          |
| -------------- | --------- | --------- | ------------------------------ |
| `--canvas-bg`  | `#f5f5f5` | `#0f0f0f` | Image viewer background        |
| `--panel-bg`   | `#ffffff` | `#141414` | Sidebar/panel backgrounds      |
| `--toolbar-bg` | `#ffffff` | `#141414` | Top/bottom toolbars            |
| `--image-bg`   | `#e5e5e5` | `#1a1a1a` | Image placeholder/checkerboard |

### 3.3 Label Colors

| Label  | Hex (Light) | Hex (Dark) | Swatch |
| ------ | ----------- | ---------- | ------ |
| Red    | `#ef4444`   | `#f87171`  | 🔴     |
| Yellow | `#eab308`   | `#facc15`  | 🟡     |
| Green  | `#22c55e`   | `#4ade80`  | 🟢     |
| Blue   | `#3b82f6`   | `#60a5fa`  | 🔵     |
| Purple | `#a855f7`   | `#c084fc`  | 🟣     |

### 3.4 Status Colors

| Status  | Light     | Dark      | Icon              |
| ------- | --------- | --------- | ----------------- |
| Success | `#22c55e` | `#4ade80` | CheckCircle       |
| Warning | `#f59e0b` | `#fbbf24` | AlertTriangle     |
| Error   | `#ef4444` | `#f87171` | XCircle           |
| Info    | `#3b82f6` | `#60a5fa` | Info              |
| Loading | `#6b7280` | `#9ca3af` | Loader (spinning) |

---

## 4. Typography

### 4.1 Font Stack

```css
/* Primary: Inter — modern, highly legible, extensive weights */
--font-sans: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;

/* Monospace: JetBrains Mono — excellent for metadata, EXIF data */
--font-mono: "JetBrains Mono", "Fira Code", "Cascadia Code", monospace;
```

### 4.2 Type Scale

| Token       | Size | Weight | Line Height | Letter Spacing | Usage                     |
| ----------- | ---- | ------ | ----------- | -------------- | ------------------------- |
| `text-xs`   | 12px | 400    | 16px        | 0              | Captions, metadata labels |
| `text-xs`   | 12px | 500    | 16px        | 0              | Panel section headers     |
| `text-sm`   | 14px | 400    | 20px        | 0              | Body text, slider labels  |
| `text-sm`   | 14px | 500    | 20px        | 0              | Button labels, tab labels |
| `text-base` | 16px | 400    | 24px        | 0              | Primary body, menu items  |
| `text-base` | 16px | 500    | 24px        | 0              | Section titles            |
| `text-lg`   | 18px | 500    | 28px        | -0.01em        | Dialog titles             |
| `text-xl`   | 20px | 600    | 28px        | -0.02em        | Page titles               |
| `text-2xl`  | 24px | 600    | 32px        | -0.02em        | Major headings            |
| `text-3xl`  | 30px | 700    | 36px        | -0.02em        | Hero text                 |

### 4.3 Monospace Scale (Metadata)

| Token               | Size | Weight | Usage                   |
| ------------------- | ---- | ------ | ----------------------- |
| `font-mono text-xs` | 12px | 400    | EXIF values, file sizes |
| `font-mono text-sm` | 14px | 400    | Dimensions, coordinates |
| `font-mono text-sm` | 14px | 500    | Histogram values        |

---

## 5. Layout Grid & Spacing

### 5.1 Base Grid

- **Base Unit:** 4px
- **Grid:** 8px implicit grid (multiples of 4)
- **Panel Padding:** 16px (4 units)
- **Component Gap:** 8px (2 units)
- **Section Gap:** 24px (6 units)

### 5.2 Desktop Layout Structure

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  TOP NAVBAR (56px height)                                                    │
│  [Logo] [Library|Develop|Export] [Search] [Theme Toggle] [Status] [Settings]  │
├──────────┬──────────────────────────────────────────────────────┬─────────────┤
│          │                                                      │             │
│  LEFT    │                                                      │  RIGHT      │
│  SIDEBAR │              IMAGE VIEWER (flexible)               │  PANEL      │
│  (240px) │                                                      │  (320px)    │
│          │     ┌──────────────────────────────────────┐        │             │
│  Catalog │     │                                      │        │  Light &    │
│  Tree    │     │         PHOTO (centered, fit)        │        │  Color      │
│          │     │                                      │        │  Effects    │
│  Coll-   │     │    [Before/After Split optional]     │        │  Detail     │
│  ections │     │                                      │        │  Optics     │
│          │     └──────────────────────────────────────┘        │  Geometry   │
│  Filters │                                                      │  Masking    │
│          │                                                      │  Presets    │
├──────────┴──────────────────────────────────────────────────────┴─────────────┤
│  BOTTOM FILMSTRIP (120px height, collapsible)                               │
│  [◀] [thumb] [thumb] [thumb] [thumb-active] [thumb] [thumb] [▶]            │
├─────────────────────────────────────────────────────────────────────────────┤
│  STATUS BAR (24px height)                                                    │
│  [12,450 images] [3 selected] [Saving...] [Ready]                         │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 5.3 Mobile Layout Structure

```
┌─────────────────────────────────┐
│  TOP NAVBAR (48px)               │
│  [≡] [Logo] [•••] [Export]      │
├─────────────────────────────────┤
│                                  │
│      IMAGE VIEWER (flexible)     │
│                                  │
│    ┌──────────────────────┐     │
│    │     PHOTO (fit)      │     │
│    │                      │     │
│    └──────────────────────┘     │
│                                  │
├─────────────────────────────────┤
│  BOTTOM TOOLBAR (56px)         │
│  [Light] [Color] [Effects] [+]  │
├─────────────────────────────────┤
│  FILMSTRIP (80px, swipeable)    │
│  [thumb] [thumb] [active] [t]  │
└─────────────────────────────────┘

Bottom Sheet (when tool active):
┌─────────────────────────────────┐
│  ═════ (drag handle)            │
│  Exposure    [====●====]  +0.50 │
│  Contrast    [====●====]  +15   │
│  Highlights  [●========]  -30     │
│  ...                            │
└─────────────────────────────────┘
```

### 5.4 Breakpoints

| Name  | Width     | Target Device                   |
| ----- | --------- | ------------------------------- |
| `xs`  | < 640px   | Mobile portrait                 |
| `sm`  | >= 640px  | Mobile landscape, small tablet  |
| `md`  | >= 768px  | Tablet portrait                 |
| `lg`  | >= 1024px | Tablet landscape, small desktop |
| `xl`  | >= 1280px | Desktop                         |
| `2xl` | >= 1536px | Large desktop, ultrawide        |

---

## 6. Component Library

### 6.1 Primitive Components (shadcn/ui base)

| Component         | Variants                             | Customization                                         |
| ----------------- | ------------------------------------ | ----------------------------------------------------- |
| **Button**        | default, ghost, outline, destructive | Smaller padding for toolbar density                   |
| **Slider**        | default, range                       | Custom track with value tooltip, dual-thumb for range |
| **Input**         | default, file                        | Compact height (32px) for dense panels                |
| **Select**        | default                              | Custom trigger with icon support                      |
| **Dialog**        | default, sheet (mobile)              | Full-screen on mobile, centered on desktop            |
| **Tooltip**       | default                              | Delay 300ms, instant on keyboard focus                |
| **Dropdown Menu** | default                              | Contextual menus for right-click                      |
| **Tabs**          | default, pills                       | Vertical tabs for panels                              |
| **Accordion**     | default                              | Used for collapsible panel sections                   |
| **Toggle**        | default, pressed                     | Tool activation states                                |
| **Toggle Group**  | default                              | Tool mode selection                                   |
| **Popover**       | default                              | Color picker, quick settings                          |
| **Toast**         | default                              | Bottom-right desktop, bottom mobile                   |
| **Skeleton**      | default                              | Loading states for images                             |
| **Progress**      | default                              | Export/import progress                                |

### 6.2 Custom Components

#### Histogram

```
┌────────────────────────────────────┐
│  RGB + Luminance Histogram         │
│  ▲                                 │
│  │    ╱╲        ╱╲                │
│  │   ╱  ╲      ╱  ╲    ╱╲        │
│  │  ╱    ╲    ╱    ╲  ╱  ╲       │
│  │ ╱      ╲  ╱      ╲╱    ╲     │
│  │╱        ╲╱                ╲    │
│  └───────────────────────────────  │
│  0          128         255       │
│  [Shadows] [Midtones] [Highlights] │
│  ◄── clipping indicators ──►      │
└────────────────────────────────────┘
```

- **Dimensions:** Full panel width × 120px height
- **Colors:** Red channel (red), Green (green), Blue (blue), Luminance (white/gray)
- **Interaction:** Click to set black/white point; drag to adjust exposure
- **Clipping Indicators:** Triangles at edges glow when clipping occurs

#### Color Wheel (3-Way)

```
      ┌─────────────┐
      │   Shadows   │
      │     ●       │
      │   ╱   ╲     │
      │  ╱  H  ╲    │
      │ ●───────●   │
      │  ╲  S  ╱    │
      │   ╲   ╱     │
      │     ●       │
      └─────────────┘
      [Luminance slider below]
```

- **Size:** 120px diameter per wheel
- **Layout:** 3 wheels in a row (Shadows | Midtones | Highlights)
- **Interaction:** Drag center dot to set hue/saturation; outer ring for hue only
- **Feedback:** Real-time preview updates

#### Filmstrip

```
┌────────────────────────────────────────────────────────────────┐
│ ◀ │ [img] [img] [img] ┃[img-active]┃ [img] [img] [img] │ ▶ │
│   │  ★★★★☆              ┃  ★★★★★   ┃              ★★☆☆☆  │   │
│   │  🔴                  ┃  🟢       ┃                  │   │
└────────────────────────────────────────────────────────────────┘
```

- **Desktop:** Horizontal, 120px height, bottom of screen
- **Mobile:** Horizontal, 80px height, swipeable
- **Active State:** 2px border in `--selection` color, slight scale up (1.02)
- **Metadata Overlay:** Star rating and color label as small badges
- **Navigation:** Arrow buttons or swipe gestures

#### Image Grid

```
┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐
│    │ │    │ │    │ │    │ │    │
│ 📷 │ │ 📷 │ │ 📷 │ │ 📷 │ │ 📷 │
│    │ │    │ │    │ │    │ │    │
│★★★★☆│ │★★★★★│ │★★☆☆☆│ │    │ │🔴   │
└────┘ └────┘ └────┘ └────┘ └────┘
```

- **Gap:** 4px (tight) or 8px (comfortable) or 16px (spacious)
- **Aspect:** Thumbnails maintain original aspect ratio
- **Selection:** Blue border + checkmark overlay for multi-select
- **Hover:** Slight brightness increase, quick action buttons appear
- **Virtual Scroll:** Only visible items rendered

---

## 7. Desktop UI Specifications

### 7.1 Library View (Grid Mode)

```
Layout:
┌─────────────────────────────────────────────────────────────────┐
│ Navbar (56px)                                                  │
├────────┬────────────────────────────────────────────┬─────────────┤
│ Sidebar│                                            │             │
│ (240px)│         Image Grid (flexible)              │  Right Panel│
│        │                                            │  (320px)    │
│ Catalog│  ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐      │  (hidden    │
│ Tree   │  │    │ │    │ │    │ │    │ │    │      │   by        │
│        │  │    │ │    │ │    │ │    │ │    │      │   default)  │
│ Coll-  │  └────┘ └────┘ └────┘ └────┘ └────┘      │             │
│ ections│                                            │             │
│        │  ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐      │             │
│ Smart  │  │    │ │    │ │    │ │    │ │    │      │             │
│ Coll-  │  │    │ │    │ │    │ │    │ │    │      │             │
│ ections│  └────┘ └────┘ └────┘ └────┘ └────┘      │             │
│        │                                            │             │
│ Filters│                                            │             │
│        │                                            │             │
├────────┴────────────────────────────────────────────┴─────────────┤
│ Filmstrip (120px, collapsible)                                   │
├───────────────────────────────────────────────────────────────────┤
│ Status Bar (24px)                                                │
└───────────────────────────────────────────────────────────────────┘
```

**Specifications:**

- **Sidebar:** Fixed 240px, collapsible to 48px (icons only)
- **Grid:** Responsive columns (min 160px, max 320px), gap 8px
- **Right Panel:** Hidden by default; opens on "Develop" mode or metadata view
- **Filmstrip:** Collapsible via chevron button; remembers state
- **Status Bar:** Persistent, shows global status info

### 7.2 Develop View (Edit Mode)

```
Layout:
┌─────────────────────────────────────────────────────────────────┐
│ Navbar (56px) — Mode: DEVELOP                                   │
├────────┬────────────────────────────────────────────┬─────────────┤
│ Left   │                                            │ Right       │
│ Toolbar│                                            │ Adjustment  │
│ (48px) │         Image Viewer (centered)            │ Panel       │
│        │                                            │ (320px)     │
│ [Select│     ┌──────────────────────────┐         │             │
│ [Crop  │     │                          │         │ Light       │
│ [Spot  │     │     PHOTO (fit/100%)     │         │  Exposure   │
│ [Brush │     │                          │         │  Contrast   │
│ [Grad  │     │  [Before/After toggle]   │         │  Highlights │
│ [Radial│     │                          │         │  Shadows    │
│ [Heal  │     └──────────────────────────┘         │  ...        │
│ [Clone │                                            │             │
│        │                                            │ Color       │
│        │                                            │  Temp/Tint  │
│        │                                            │  Vibrance   │
│        │                                            │  ...        │
│        │                                            │             │
│        │                                            │ [Histogram] │
├────────┴────────────────────────────────────────────┴─────────────┤
│ Filmstrip (120px)                                                │
├───────────────────────────────────────────────────────────────────┤
│ Status Bar                                                       │
└───────────────────────────────────────────────────────────────────┘
```

**Specifications:**

- **Left Toolbar:** Icon-only vertical bar, 48px wide, tool groups separated by dividers
- **Image Viewer:** Centered, checkerboard background for transparency; zoom controls overlay
- **Right Panel:** 320px fixed, scrollable, accordion sections for each panel
- **Active Tool:** Highlights in toolbar; cursor changes in viewer (crosshair, brush, etc.)
- **Before/After:** `\\` key toggle; vertical split draggable; long-press on mobile

### 7.3 Panel Specifications

#### Light & Color Panel

```
┌─────────────────────────────┐
│ ▼ Light                     │
│ Exposure    [====●====] 0.00│
│ Contrast    [====●====] 0   │
│ Highlights  [====●====] 0   │
│ Shadows     [====●====] 0   │
│ Whites      [====●====] 0   │
│ Blacks      [====●====] 0   │
│                             │
│ ▼ Color                     │
│ Temp        [====●====] 5500│
│ Tint        [====●====] 0   │
│ Vibrance    [====●====] 0   │
│ Saturation  [====●====] 0   │
│                             │
│ [Auto] [Reset Panel]        │
└─────────────────────────────┘
```

- **Slider Height:** 32px track, 16px thumb
- **Value Display:** Right-aligned, tabular nums, highlights when modified
- **Reset:** Appears only when value != default; single click resets
- **Auto Button:** One-click AI auto-enhance

#### Color Grading Panel

```
┌─────────────────────────────┐
│ ▼ Color Grading             │
│                             │
│  Shadows  Midtones Highlights│
│   [○]       [○]       [○]   │
│  (wheel)   (wheel)   (wheel)│
│                             │
│ Blending    [====●====] 50  │
│ Balance     [====●====] 0   │
│                             │
│ ▼ HSL / Color Mixer         │
│ Red    [H][S][L]            │
│ Orange [H][S][L]            │
│ ...                           │
│                             │
│ ▼ LUT                       │
│ [Import LUT...]             │
│ Warm Film    [====●====] 75 │
└─────────────────────────────┘
```

#### Masking Panel

```
┌─────────────────────────────┐
│ ▼ Masking                   │
│ [+ Create Mask]             │
│                             │
│ ┌─ Mask 1: Subject (AI) ─┐  │
│ │ [👁] [⇄ invert] [🗑]    │  │
│ │ Combine: [New mask ▾]    │  │
│ │ Density ────●─── 100     │  │
│ │ Exposure +0.50           │  │
│ └──────────────────────────┘  │
│                             │
│ ┌─ Mask 2: Brush ────────┐  │
│ │ Combine: [Subtract ▾]    │  │
│ │ Erase ○  Size / Feather  │  │
│ │ / Flow (tooltips)        │  │
│ └──────────────────────────┘  │
│ (Radial: Feather + Angle)   │
│                             │
│ [Brush][Linear][Radial]     │
│ [Select Subject]            │
│ [Select Background]         │
│ [x] Show overlay            │
└─────────────────────────────┘

Combine modes are New mask / Add / Subtract / Intersect. Select Subject/Background run automatically (no click on the photo). The red overlay is visible only while this panel is open and hides while a slider is being dragged.
```

---

## 8. Mobile UI Specifications

### 8.1 Mobile Library View

```
┌─────────────────────────────┐
│ [≡] LUMEN    [🔍] [•••]   │
├─────────────────────────────┤
│ All Photos (2,450)  [▼]   │
├─────────────────────────────┤
│ ┌────┐ ┌────┐ ┌────┐       │
│ │    │ │    │ │    │       │
│ │ 📷 │ │ 📷 │ │ 📷 │       │
│ │    │ │    │ │    │       │
│ │★★★★☆│ │★★★★★│ │    │       │
│ └────┘ └────┘ └────┘       │
│ ┌────┐ ┌────┐ ┌────┐       │
│ │    │ │    │ │    │       │
│ │ 📷 │ │ 📷 │ │ 📷 │       │
│ │    │ │    │ │    │       │
│ │    │ │🔴   │ │🟢   │       │
│ └────┘ └────┘ └────┘       │
│                             │
│         ┌─────┐             │
│         │  +  │  (FAB)      │
│         └─────┘             │
└─────────────────────────────┘
```

**Specifications:**

- **Grid:** 3 columns on portrait, 4–5 on landscape
- **Thumbnail:** Square crop with original aspect badge
- **Selection Mode:** Long-press to enter multi-select; checkmarks appear
- **FAB (Floating Action Button):** Bottom-right, primary color, for quick import
- **Navigation:** Bottom tab bar (Library | Develop | Export)

### 8.2 Mobile Develop View

```
┌─────────────────────────────┐
│ [←] [1/450]    [Undo] [•••]│
├─────────────────────────────┤
│                             │
│      ┌──────────────┐       │
│      │              │       │
│      │    PHOTO     │       │
│      │              │       │
│      │  (pinch to   │       │
│      │   zoom)      │       │
│      │              │       │
│      └──────────────┘       │
│                             │
├─────────────────────────────┤
│ [Light] [Color] [Effects] [+]│
├─────────────────────────────┤
│ ┌────┐ ┌────┐ ┌────┐ ┌────┐│
│ │    │ │    │ │    │ │    ││
│ │thmb│ │thmb│ │actv│ │thmb││
│ │    │ │    │ │    │ │    ││
│ └────┘ └────┘ └────┘ └────┘│
└─────────────────────────────┘
```

**Specifications:**

- **Image Viewer:** Full width, tap to show/hide chrome
- **Bottom Toolbar:** Scrollable horizontal tabs for tool categories
- **Tool Activation:** Opens Bottom Sheet with sliders
- **Filmstrip:** Horizontal scroll, 80px height
- **Gesture Overlay:** Pinch zoom, double-tap fit/100%, swipe prev/next

### 8.3 Mobile Bottom Sheet (Tool Panel)

```
┌─────────────────────────────┐
│ ═════ (drag handle, 24px)  │
│ Light                    [✕]│
├─────────────────────────────┤
│                             │
│ Exposure                   │
│ [========●=============]   │
│ -5.00    0.00    +5.00    │
│                             │
│ Contrast                   │
│ [========●=============]   │
│ -100      0      +100      │
│                             │
│ Highlights                 │
│ [========●=============]   │
│ -100      0      +100      │
│                             │
│ [Reset Panel]  [Auto]      │
│                             │
├─────────────────────────────┤
│ [Histogram mini]            │
└─────────────────────────────┘
```

**Specifications:**

- **Height:** 50% of screen (default), expandable to 85%
- **Drag Handle:** 24px hit area, visual indicator
- **Backdrop:** Semi-transparent overlay on viewer
- **Dismiss:** Swipe down, tap backdrop, or tap X
- **Scroll:** Internal scroll for long panels

### 8.4 Mobile Gesture Reference

| Gesture               | Context        | Action                                     |
| --------------------- | -------------- | ------------------------------------------ |
| **Single Tap**        | Image viewer   | Toggle chrome (navbar, toolbar) visibility |
| **Double Tap**        | Image viewer   | Toggle fit-to-screen / 100% zoom           |
| **Pinch**             | Image viewer   | Zoom in/out                                |
| **Two-finger rotate** | Image viewer   | Rotate view (not edit)                     |
| **Pan (1 finger)**    | Zoomed image   | Pan around image                           |
| **Swipe Left/Right**  | Image viewer   | Previous / Next image                      |
| **Swipe Up**          | Image viewer   | Open tool bottom sheet                     |
| **Swipe Down**        | Bottom sheet   | Close bottom sheet                         |
| **Long Press**        | Grid thumbnail | Enter multi-select mode                    |
| **Long Press**        | Image viewer   | Quick rating menu                          |
| **Edge Swipe Left**   | Any screen     | Open sidebar drawer                        |
| **Edge Swipe Right**  | Sidebar open   | Close sidebar drawer                       |

---

## 9. Touch Gesture System

### 9.1 Gesture Architecture

```typescript
// shared/lib/gestures.ts
interface GestureConfig {
  minSwipeDistance: number // 50px
  maxTapDuration: number // 300ms
  maxTapMovement: number // 10px
  doubleTapDelay: number // 300ms
  longPressDelay: number // 500ms
  pinchThreshold: number // 0.1 scale delta
  rotationThreshold: number // 15 degrees
}

interface GestureState {
  startX: number
  startY: number
  startTime: number
  startDistance: number // For pinch
  startAngle: number // For rotate
  isMultiTouch: boolean
  pointers: Map<number, PointerEvent>
}

export function useImageGestures(
  ref: RefObject<HTMLElement>,
  handlers: {
    onTap?: (e: PointerEvent) => void
    onDoubleTap?: (e: PointerEvent) => void
    onLongPress?: (e: PointerEvent) => void
    onPinch?: (scale: number, center: Point) => void
    onRotate?: (angle: number, center: Point) => void
    onPan?: (deltaX: number, deltaY: number) => void
    onSwipe?: (direction: "left" | "right" | "up" | "down") => void
  }
) {
  // Implementation using Pointer Events API
  // Supports mouse, touch, and stylus input
}
```

### 9.2 Gesture Visual Feedback

| Gesture    | Visual Feedback                                         |
| ---------- | ------------------------------------------------------- |
| Tap        | Subtle ripple at tap point (48px radius, 200ms)         |
| Long Press | Scale down item to 0.95, haptic feedback (if available) |
| Pinch Zoom | Real-time image scale with smooth interpolation         |
| Pan        | Image follows finger with momentum on release           |
| Swipe      | Page transitions with parallax effect                   |
| Edge Swipe | Sidebar slides in with shadow depth animation           |

---

## 10. Animation & Motion

### 10.1 Animation Principles

| Principle               | Value                               | Usage                              |
| ----------------------- | ----------------------------------- | ---------------------------------- |
| **Duration (micro)**    | 100–150ms                           | Button presses, toggles, checkbox  |
| **Duration (standard)** | 200–300ms                           | Panel open/close, modal, toast     |
| **Duration (macro)**    | 400–500ms                           | Page transitions, sidebar collapse |
| **Easing (standard)**   | `cubic-bezier(0.4, 0, 0.2, 1)`      | Most transitions                   |
| **Easing (decelerate)** | `cubic-bezier(0, 0, 0.2, 1)`        | Entering elements                  |
| **Easing (accelerate)** | `cubic-bezier(0.4, 0, 1, 1)`        | Exiting elements                   |
| **Easing (bounce)**     | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Playful elements (FAB)             |

### 10.2 Component Animations

#### Panel Slide (Desktop)

```
Initial:  translateX(-100%), opacity: 0
Animate:  translateX(0), opacity: 1
Duration: 300ms
Easing:   cubic-bezier(0.4, 0, 0.2, 1)
```

#### Bottom Sheet (Mobile)

```
Initial:  translateY(100%)
Animate:  translateY(0)
Duration: 400ms
Easing:   cubic-bezier(0.32, 0.72, 0, 1)
Backdrop: opacity 0 → 0.5, black
```

#### Image Grid Item

```
Enter:   scale(0.9), opacity(0) → scale(1), opacity(1)
Stagger:  20ms per item
Duration: 200ms
Hover:    scale(1.02), shadow increase
Select:   border-color transition 150ms
```

#### Toast Notification

```
Enter:    translateY(100%), opacity(0) → translateY(0), opacity(1)
Duration: 300ms
Exit:     translateX(100%), opacity(0)
Duration: 200ms
Auto-dismiss: 4000ms
```

#### Loading Skeleton

```
Animation: shimmer gradient sweep left to right
Duration:  1500ms
Repeat:    infinite
```

### 10.3 Before/After Transition

```
Split Mode:
  - Drag handle: 4px wide, primary color
  - On drag: smooth 1:1 pixel tracking
  - Release: snap to nearest pixel (no animation)

Toggle Mode:
  - Crossfade: 300ms
  - Easing: ease-in-out
```

---

## 11. Accessibility (A11y)

### 11.1 Keyboard Navigation

| Key                | Context               | Action                                     |
| ------------------ | --------------------- | ------------------------------------------ |
| `Tab`              | Global                | Move focus to next interactive element     |
| `Shift+Tab`        | Global                | Move focus to previous interactive element |
| `Enter/Space`      | Buttons, toggles      | Activate                                   |
| `Arrow Keys`       | Sliders               | Adjust value by step                       |
| `Shift+Arrow`      | Sliders               | Adjust value by large step                 |
| `Home/End`         | Sliders               | Min/max value                              |
| `Escape`           | Modals, sheets, menus | Close/dismiss                              |
| `G`                | Global                | Go to Grid view                            |
| `D`                | Global                | Go to Develop view                         |
| `E`                | Global                | Go to Loupe view                           |
| `F`                | Global                | Full screen                                |
| `L`                | Global                | Lights out mode (dim chrome)               |
| `\`                | Develop               | Before/After toggle                        |
| `1-5`              | Grid/Develop          | Set star rating                            |
| `6-0`              | Grid/Develop          | Set color label                            |
| `P`                | Grid/Develop          | Flag as Pick                               |
| `X`                | Grid/Develop          | Flag as Reject                             |
| `Ctrl/Cmd+Z`       | Global                | Undo                                       |
| `Ctrl/Cmd+Shift+Z` | Global                | Redo                                       |
| `Ctrl/Cmd+A`       | Grid                  | Select all                                 |
| `Ctrl/Cmd+D`       | Develop               | Deselect                                   |
| `+/-`              | Develop               | Zoom in/out                                |
| `0`                | Develop               | Fit to screen                              |
| `R`                | Develop               | Activate crop tool                         |
| `Q`                | Develop               | Activate spot removal                      |
| `K`                | Develop               | Activate adjustment brush                  |
| `M`                | Develop               | Activate graduated filter                  |
| `Shift+M`          | Develop               | Activate radial filter                     |

### 11.2 Screen Reader Support

```tsx
// Example: Accessible slider component
<div role="group" aria-label="Light adjustments">
  <label id="exposure-label">Exposure</label>
  <div
    role="slider"
    aria-labelledby="exposure-label"
    aria-valuemin={-5}
    aria-valuemax={5}
    aria-valuenow={0.5}
    aria-valuetext="0.50 EV"
    aria-orientation="horizontal"
    tabIndex={0}
  >
    {/* Visual slider track and thumb */}
  </div>
</div>
```

### 11.3 Focus Management

- **Focus Trap:** Modal dialogs trap focus within themselves
- **Focus Return:** On modal close, focus returns to trigger element
- **Focus Visible:** Only show focus ring on keyboard navigation (not mouse click)
- **Skip Link:** "Skip to main content" link for screen reader users

### 11.4 Color Contrast

| Element            | Minimum Ratio | Target Ratio |
| ------------------ | ------------- | ------------ |
| Body text          | 4.5:1         | 7:1          |
| Large text (18px+) | 3:1           | 4.5:1        |
| UI controls        | 3:1           | 4.5:1        |
| Focus indicators   | 3:1           | 4.5:1        |

### 11.5 Reduced Motion

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

---

## 12. Icon System

### 12.1 Icon Library

**Primary:** Lucide React — consistent, open-source, tree-shakeable

### 12.2 Icon Sizes

| Size | Dimension | Usage                            |
| ---- | --------- | -------------------------------- |
| `xs` | 12px      | Inline text, badges              |
| `sm` | 16px      | Buttons, list items, tabs        |
| `md` | 20px      | Toolbar buttons, navigation      |
| `lg` | 24px      | Empty states, feature highlights |
| `xl` | 32px      | Hero sections, onboarding        |

### 12.3 Icon Categories

| Category         | Icons                                                                  |
| ---------------- | ---------------------------------------------------------------------- |
| **Navigation**   | Home, Grid, Layout, Image, Settings, ChevronLeft/Right/Up/Down         |
| **Actions**      | Plus, Minus, Trash2, Copy, Download, Upload, RotateCcw, Undo, Redo     |
| **Editing**      | Crop, RotateCw, FlipHorizontal, Wand2, Paintbrush, Eraser, Eye, EyeOff |
| **View**         | ZoomIn, ZoomOut, Maximize, Minimize, Split, Columns, Sun, Moon         |
| **Organization** | Star, Flag, Tag, Folder, FolderOpen, Filter, SortAsc, Search           |
| **Status**       | Check, X, AlertCircle, AlertTriangle, Info, Loader2, CircleDot         |
| **Media**        | Play, Pause, SkipForward, SkipBack, Volume2, VolumeX                   |

### 12.4 Custom Icons

For LUMEN-specific concepts not in Lucide:

- **Histogram icon:** Custom SVG (3-bar chart)
- **Color wheel icon:** Custom SVG (circular gradient)
- **Mask icon:** Custom SVG (overlapping circles)
- **3D LUT icon:** Custom SVG (cube grid)

---

## 13. Responsive Behavior Matrix

### 13.1 Layout Transformations

| Element          | Desktop (>=1280px)       | Tablet (768–1279px)        | Mobile (<768px)             |
| ---------------- | ------------------------ | -------------------------- | --------------------------- |
| **Sidebar**      | Fixed 240px, collapsible | Collapsible drawer (280px) | Drawer (full width overlay) |
| **Right Panel**  | Fixed 320px              | Collapsible drawer         | Bottom sheet                |
| **Filmstrip**    | Bottom, 120px            | Bottom, 100px              | Bottom, 80px                |
| **Toolbar**      | Vertical left, 48px      | Horizontal top             | Horizontal bottom           |
| **Grid Columns** | Auto (min 200px)         | Auto (min 180px)           | 2–3 fixed                   |
| **Navbar**       | Full, all items          | Condensed, menu overflow   | Hamburger + essential       |
| **Status Bar**   | Full text                | Abbreviated                | Hidden (toast only)         |
| **Histogram**    | Full panel width         | Full panel width           | Collapsed to mini           |
| **Color Wheels** | 3 in a row               | 3 in a row                 | Stacked vertically          |
| **Sliders**      | Horizontal               | Horizontal                 | Horizontal (full width)     |

### 13.2 Touch Target Sizes

| Target Type            | Minimum Size | Recommended |
| ---------------------- | ------------ | ----------- |
| **Buttons**            | 44×44px      | 48×48px     |
| **Sliders**            | 44px height  | 48px height |
| **Grid items**         | 80×80px      | 120×120px   |
| **Filmstrip thumbs**   | 60×60px      | 80×80px     |
| **Close/Action icons** | 44×44px      | 44×44px     |
| **Drawer drag handle** | 48×24px      | 48×32px     |

---

## 14. Screen Specifications

### 14.1 Onboarding / Welcome Screen

```
┌─────────────────────────────────────────────────────────────────┐
│                                                                 │
│                    [LUMEN Logo Large]                            │
│                                                                 │
│              Professional Photo Editing                         │
│                 In Your Browser                                 │
│                                                                 │
│         ┌─────────────────────────────┐                         │
│         │    Open Project Folder      │                         │
│         └─────────────────────────────┘                         │
│                                                                 │
│         ┌─────────────────────────────┐                         │
│         │    Import Photos              │                         │
│         └─────────────────────────────┘                         │
│                                                                 │
│         Recent Projects:                                          │
│         ┌─────────────────────────────────────────┐               │
│         │ 📁 Wedding_Aug_2024          2,450 imgs │               │
│         │ 📁 Bali_Trip_2024              1,200 imgs │               │
│         └─────────────────────────────────────────┘               │
│                                                                 │
│         [?] Help    [⚙] Settings                                │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Specifications:**

- **Background:** `--canvas-bg` with subtle gradient
- **Logo:** 64px, centered
- **Primary CTA:** Full width on mobile, 320px on desktop
- **Recent Projects:** Card list, hover highlight
- **Footer:** Links to help, settings, about

### 14.2 Import Dialog

```
┌─────────────────────────────────────────────────────────────────┐
│  Import Photos                                    [✕]          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                                                         │   │
│  │              [Folder Icon Large]                        │   │
│  │                                                         │   │
│  │         Drag & drop photos or folders here              │   │
│  │                                                         │   │
│  │              — or —                                     │   │
│  │                                                         │   │
│  │         [Select from Computer]                        │   │
│  │                                                         │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Options:                                                       │
│  [✓] Include subfolders                                         │
│  [✓] Generate smart previews                                    │
│  [ ] Don't import suspected duplicates                        │
│                                                                 │
│  Supported: JPEG, PNG, TIFF, HEIC, RAW (CR2/CR3, NEF, ARW...) │
│                                                                 │
│                              [Cancel]  [Import]                │
└─────────────────────────────────────────────────────────────────┘
```

### 14.3 Export Dialog

```
┌─────────────────────────────────────────────────────────────────┐
│  Export                                           [✕]          │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐ ┌─────────────────────────────────────────┐   │
│  │ Location    │ │  Format: [JPEG ▼]                       │   │
│  │             │ │  Quality: [====●====] 85%               │   │
│  │  [Same as   │ │                                         │   │
│  │   source]   │ │  Color Space: [sRGB ▼]                  │   │
│  │             │ │  Resize: [Long Edge ▼] 2048px           │   │
│  │  [Choose    │ │  Resolution: 240 PPI                    │   │
│  │   folder]   │ │                                         │   │
│  │             │ │  [✓] Sharpen for: [Screen ▼]            │   │
│  │             │ │  [✓] Include metadata                   │   │
│  │             │ │  [ ] Watermark                          │   │
│  └─────────────┘ └─────────────────────────────────────────┘   │
│                                                                 │
│  File Naming:                                                   │
│  [{OriginalName}_{Sequence}]  [Edit Template]                  │
│                                                                 │
│  Exporting 3 of 12...                                           │
│  [██████████████████░░░░░░░░░░░░░░] 25%                        │
│                                                                 │
│                              [Cancel]  [Export]                │
└─────────────────────────────────────────────────────────────────┘
```

### 14.4 Settings Screen

```
┌─────────────────────────────────────────────────────────────────┐
│  Settings                                          [←]         │
├────────────────┬────────────────────────────────────────────────┤
│ General        │                                                │
│ Appearance     │  Appearance                                    │
│ Performance    │                                                │
│ Shortcuts      │  Theme:  [○ Light  ● Dark  ○ System]        │
│ AI Models      │                                                │
│ Storage        │  Accent Color: [●] [○] [○] [○] [○]         │
│ About          │                                                │
│                │  Interface Density: [○ Compact  ● Normal]    │
│                │                                                │
│                │  ─────────────────────────────────────────     │
│                │                                                │
│                │  Preview Resolution: [1920px ▼]                │
│                │  Default Export Quality: [85% ▼]               │
│                │                                                │
│                │  [Reset to Defaults]                           │
│                │                                                │
└────────────────┴────────────────────────────────────────────────┘
```

---

## 15. Appendices

### Appendix A: CSS Custom Properties Reference

```css
/* Complete token list for reference */
:root {
  /* Colors */
  --color-black: #000000;
  --color-white: #ffffff;
  --color-gray-50: #fafafa;
  --color-gray-100: #f5f5f5;
  --color-gray-200: #e5e5e5;
  --color-gray-300: #d4d4d4;
  --color-gray-400: #a3a3a3;
  --color-gray-500: #737373;
  --color-gray-600: #525252;
  --color-gray-700: #404040;
  --color-gray-800: #262626;
  --color-gray-900: #171717;
  --color-gray-950: #0a0a0a;

  /* Semantic mapping (light) */
  --surface-1: var(--color-white);
  --surface-2: var(--color-gray-50);
  --surface-3: var(--color-gray-100);
  --text-1: var(--color-gray-900);
  --text-2: var(--color-gray-700);
  --text-3: var(--color-gray-500);
}

.dark {
  --surface-1: var(--color-gray-950);
  --surface-2: var(--color-gray-900);
  --surface-3: var(--color-gray-800);
  --text-1: var(--color-gray-50);
  --text-2: var(--color-gray-300);
  --text-3: var(--color-gray-500);
}
```

### Appendix B: Shadow Tokens

```css
--shadow-1: 0 1px 2px 0 rgb(0 0 0 / 0.05);
--shadow-2: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1);
--shadow-3: 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1);
--shadow-4: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1);
--shadow-5: 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1);
```

### Appendix C: Z-Index Scale

| Layer    | Z-Index | Elements            |
| -------- | ------- | ------------------- |
| Base     | 0       | Normal content      |
| Sticky   | 100     | Sticky headers      |
| Fixed    | 200     | Fixed navbars       |
| Backdrop | 300     | Modal backdrops     |
| Modal    | 400     | Dialogs, drawers    |
| Popover  | 500     | Dropdowns, tooltips |
| Toast    | 600     | Notifications       |
| Drag     | 700     | Drag overlays       |
| Max      | 9999    | Critical overlays   |

### Appendix D: Responsive Type Scale

| Token       | Mobile | Tablet | Desktop |
| ----------- | ------ | ------ | ------- |
| `text-xs`   | 11px   | 12px   | 12px    |
| `text-sm`   | 13px   | 14px   | 14px    |
| `text-base` | 15px   | 16px   | 16px    |
| `text-lg`   | 17px   | 18px   | 18px    |
| `text-xl`   | 19px   | 20px   | 20px    |
| `text-2xl`  | 22px   | 24px   | 24px    |

---

_End of User Interface Design Document_
