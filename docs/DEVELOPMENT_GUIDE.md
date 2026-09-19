# Development Guide

# LUMEN — Client-Side Photo Editor

**Version:** 1.0.0  
**Date:** July 2026  
**Purpose:** Quick-start reference for developers joining the project

---

## Table of Contents

1. [Getting Started](#1-getting-started)
2. [Development Workflow](#2-development-workflow)
3. [Code Standards](#3-code-standards)
4. [Feature Development Guide](#4-feature-development-guide)
5. [Testing Guidelines](#5-testing-guidelines)
6. [Performance Checklist](#6-performance-checklist)
7. [Common Patterns](#7-common-patterns)
8. [Troubleshooting](#8-troubleshooting)

---

## 1. Getting Started

### 1.1 Prerequisites

- **Node.js:** >= 20.0.0 (LTS recommended)
- **pnpm:** >= 9.0.0 (`npm install -g pnpm`)
- **Git:** >= 2.40
- **Browser:** Chrome 120+ (for development with File System Access API)

### 1.2 Installation

```bash
# Clone the repository
git clone https://github.com/your-org/lumen.git
cd lumen

# Install dependencies
pnpm install

# Start development server
pnpm dev

# Open http://localhost:5173
```

### 1.3 Environment Setup

```bash
# Copy environment template
cp .env.example .env.local

# Required: COOP/COEP headers for WASM support
# The dev server is pre-configured in vite.config.ts
```

### 1.4 Project Scripts

| Script          | Command                                     | Description                                                                                                            |
| --------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `dev`           | `pnpm dev`                                  | Start Vite dev server with HMR                                                                                         |
| `build`         | `pnpm build`                                | Production build with type checking                                                                                    |
| `preview`       | `pnpm preview`                              | Preview production build locally                                                                                       |
| `test`          | `pnpm test`                                 | Run Vitest unit tests                                                                                                  |
| `test:e2e`      | `pnpm test:e2e`                             | Run Playwright E2E tests                                                                                               |
| `lint`          | `pnpm lint`                                 | Run ESLint on all files                                                                                                |
| `lint:fix`      | `pnpm lint:fix`                             | Auto-fix ESLint issues                                                                                                 |
| `format`        | `pnpm format`                               | Run Prettier on all files                                                                                              |
| `typecheck`     | `pnpm typecheck`                            | Run TypeScript compiler (no emit)                                                                                      |
| `ci`            | `pnpm run ci`                               | Full pipeline: lint + typecheck + test + guards + build + size budget (`pnpm ci` is a built-in pnpm command and fails) |
| `check`         | `pnpm check`                                | Guards only: forbidden deps, import cycles, traceability, guard self-tests                                             |
| `test:coverage` | `pnpm test:coverage && pnpm check:coverage` | Coverage per area; fails if an area drops below `scripts/coverage-baseline.json`                                       |
| `test:golden`   | `pnpm test:golden`                          | Golden-image render tests (Chromium + SwiftShader); `GOLDEN_UPDATE=1` rewrites references                              |
| `test:perf`     | `pnpm build && pnpm test:perf`              | Production performance baseline → `perf/baseline.json`; then `pnpm check:perf`                                         |
| `icons`         | `pnpm icons`                                | Regenerate PWA icons (dependency-free PNG encoder)                                                                     |

> **Models & training.** ONNX models live in `public/models/` (see its README, including the cache-busting `MODEL_VERSIONS` procedure when replacing one). The Auto-Enhance CNN is trained by the standalone Python project in `training/auto-enhance-cnn/` — outside `src/`, the Vite build, `tsconfig` and the FSD lint rules; only the exported `.onnx` crosses over. `pnpm test` covers the TS side (CNN output decoding, fallbacks); the Python side has its own `test_render.py` / `test_dataset.py` / `smoke_test.py`.

---

## 2. Development Workflow

### 2.1 Git Branching Strategy

```
main        ── Production-ready code
  │
  ├── develop  ── Integration branch for features
  │     │
  │     ├── feature/catalog-grid    ── Feature branches
  │     ├── feature/ai-masking
  │     └── feature/export-dialog
  │
  ├── hotfix/raw-decoder-crash      ── Critical fixes
  └── release/v1.0.0               ── Release preparation
```

### 2.2 Commit Convention

We follow **Conventional Commits**:

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

**Types:**

- `feat:` New feature
- `fix:` Bug fix
- `docs:` Documentation only
- `style:` Code style (formatting, no logic change)
- `refactor:` Code refactoring
- `perf:` Performance improvement
- `test:` Adding or updating tests
- `chore:` Build process, dependencies, etc.

**Examples:**

```
feat(catalog): add virtual scrolling for 10k images
fix(image-processing): correct exposure calculation in linear space
docs(readme): update installation instructions
refactor(masking): extract brush logic into separate hook
```

### 2.3 Pull Request Template

```markdown
## Description

Brief description of changes

## Type of Change

- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Checklist

- [ ] Code follows project style guidelines
- [ ] Self-review completed
- [ ] Tests added/updated
- [ ] Documentation updated
- [ ] No console errors
- [ ] Works in both light and dark mode
- [ ] Responsive on mobile and desktop

## Screenshots (if UI changes)
```

---

## 3. Code Standards

### 3.1 File Organization

```
Every module (feature/widget/entity) MUST follow this structure:

feature-name/
├── model/          # Types, schemas, constants
│   ├── types.ts
│   └── constants.ts
├── api/            # Business logic, services, hooks
│   ├── use-feature.ts
│   └── feature-service.ts
├── lib/            # Pure utility functions
│   └── feature-utils.ts
├── ui/             # React components
│   ├── FeatureComponent.tsx
│   └── FeatureSubComponent.tsx
└── index.ts        # Public API exports ONLY
```

### 3.2 Import Order

```typescript
// 1. React and framework imports
import { useState, useCallback } from "react"

// 2. Third-party libraries
import { motion } from "framer-motion"

// 3. Absolute imports (shared, entities)
import { cn } from "@shared/lib/cn"
import { Button } from "@shared/ui/button"

// 4. Relative imports (same feature)
import { useFeature } from "../api/use-feature"
import { FeatureCard } from "./FeatureCard"

// 5. Type-only imports
import type { FeatureProps } from "../model/types"
```

### 3.3 Component Structure

```typescript
// 1. Imports
// 2. Types/Interfaces (if not in model)
// 3. Component (function declaration, not arrow function for display name)
// 4. Helper functions (below component or in lib/)
// 5. Exports

export function FeatureCard({ title, description, onAction }: FeatureCardProps) {
  // Hooks first
  const [isExpanded, setIsExpanded] = useState(false);

  // Callbacks
  const handleToggle = useCallback(() => {
    setIsExpanded(prev => !prev);
  }, []);

  // Derived state
  const summary = isExpanded ? description : truncate(description, 100);

  // Render
  return (
    <article className="rounded-lg border bg-card p-4">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{summary}</p>
      <Button onClick={handleToggle} variant="ghost" size="sm">
        {isExpanded ? 'Show less' : 'Show more'}
      </Button>
    </article>
  );
}
```

### 3.4 Hook Rules

```typescript
// ✅ DO: Extract complex logic into custom hooks
export function useImageZoom() {
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })

  const handleZoomIn = useCallback(() => {
    setZoom(z => Math.min(z * 1.25, 16))
  }, [])

  const handleZoomOut = useCallback(() => {
    setZoom(z => Math.max(z / 1.25, 0.1))
  }, [])

  return { zoom, pan, handleZoomIn, handleZoomOut, setPan }
}

// ❌ DON'T: Put everything in useEffect
// ❌ DON'T: Create hooks that are only used once
// ❌ DON'T: Return more than 5 values from a hook
```

---

## 4. Feature Development Guide

### 4.1 Adding a New Feature

**Step 1:** Create feature directory

```bash
mkdir -p src/features/my-feature/{model,api,lib,ui}
touch src/features/my-feature/index.ts
```

**Step 2:** Define types in `model/types.ts`

```typescript
export interface MyFeatureState {
  items: MyFeatureItem[]
  isLoading: boolean
}

export interface MyFeatureItem {
  id: string
  name: string
  value: number
}
```

**Step 3:** Create service in `api/my-feature-service.ts`

```typescript
export class MyFeatureService {
  async fetchItems(): Promise<MyFeatureItem[]> {
    // Implementation
  }
}
```

**Step 4:** Create hook in `api/use-my-feature.ts`

```typescript
export function useMyFeature() {
  const [items, setItems] = useState<MyFeatureItem[]>([])
  // ...
  return { items, isLoading }
}
```

**Step 5:** Create UI component in `ui/MyFeatureWidget.tsx`

```typescript
export function MyFeatureWidget() {
  const { items, isLoading } = useMyFeature()
  // ...
}
```

**Step 6:** Export public API in `index.ts`

```typescript
export { MyFeatureWidget } from "./ui/MyFeatureWidget"
export { useMyFeature } from "./api/use-my-feature"
export type { MyFeatureState, MyFeatureItem } from "./model/types"
```

### 4.2 Adding a New Store Slice

```typescript
// features/my-feature/model/my-feature-slice.ts
import { StateCreator } from "zustand"

export interface MyFeatureSlice {
  myFeature: {
    data: MyFeatureData
    setData: (data: MyFeatureData) => void
  }
}

export const createMyFeatureSlice: StateCreator<MyFeatureSlice, [], [], MyFeatureSlice> = set => ({
  myFeature: {
    data: initialData,
    setData: data =>
      set(state => ({
        myFeature: { ...state.myFeature, data }
      }))
  }
})
```

---

## 5. Testing Guidelines

### 5.1 Unit Test Pattern

```typescript
// features/my-feature/lib/__tests__/my-utils.test.ts
import { describe, it, expect } from "vitest"
import { calculateValue } from "../my-utils"

describe("calculateValue", () => {
  it("should return correct value for positive input", () => {
    expect(calculateValue(5)).toBe(10)
  })

  it("should handle zero input", () => {
    expect(calculateValue(0)).toBe(0)
  })

  it("should throw for negative input", () => {
    expect(() => calculateValue(-1)).toThrow("Input must be positive")
  })
})
```

### 5.2 Component Test Pattern

```typescript
// features/my-feature/ui/__tests__/MyWidget.test.tsx
import { render, screen, fireEvent } from '@testing-library/react';
import { MyWidget } from '../MyWidget';

describe('MyWidget', () => {
  it('renders with default state', () => {
    render(<MyWidget />);
    expect(screen.getByText('My Widget')).toBeInTheDocument();
  });

  it('handles user interaction', () => {
    render(<MyWidget />);
    fireEvent.click(screen.getByRole('button', { name: /toggle/i }));
    expect(screen.getByText('Active')).toBeInTheDocument();
  });
});
```

### 5.3 Test Coverage Requirements

| Module Type      | Minimum Coverage |
| ---------------- | ---------------- |
| Utilities (lib/) | 90%              |
| Services (api/)  | 80%              |
| Hooks (api/)     | 70%              |
| Components (ui/) | 60%              |
| Pages (pages/)   | 50%              |

---

## 6. Performance Checklist

Before submitting a PR, verify:

### 6.1 Rendering Performance

- [ ] No unnecessary re-renders (check with React DevTools Profiler)
- [ ] `React.memo` used for pure components receiving stable props
- [ ] `useMemo` used for expensive computations
- [ ] `useCallback` used for functions passed to child components
- [ ] No inline object/array creation in render (use `useMemo`)

### 6.2 Image Processing Performance

- [ ] WebGL textures reused (not recreated per frame)
- [ ] Shader programs cached
- [ ] Preview resolution capped at 1920px long edge
- [ ] Thumbnails generated at multiple sizes
- [ ] Full-resolution processing happens in Web Worker

### 6.3 Bundle Performance

- [ ] No large dependencies imported synchronously
- [ ] AI models lazy-loaded
- [ ] RAW decoder loaded on-demand
- [ ] Code-split at route level
- [ ] Tree-shaking verified (no unused imports)

### 6.4 Memory Performance

- [ ] Object URLs revoked after use (`URL.revokeObjectURL`)
- [ ] WebGL textures deleted when no longer needed
- [ ] Event listeners cleaned up in useEffect cleanup
- [ ] Zustand store not holding unnecessary data
- [ ] Large arrays processed in chunks

---

## 7. Common Patterns

### 7.1 Debounced Store Update

```typescript
import { useCallback, useRef } from "react"

export function useDebouncedStoreUpdate<T>(updater: (value: T) => void, delay = 300) {
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>()

  return useCallback(
    (value: T) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
      timeoutRef.current = setTimeout(() => {
        updater(value)
      }, delay)
    },
    [updater, delay]
  )
}
```

### 7.2 Async Operation with Status

```typescript
export async function withStatus<T>(operationId: string, label: string, operation: () => Promise<T>): Promise<T> {
  const status = useStatusStore.getState()
  status.startOperation(operationId, label)

  try {
    const result = await operation()
    status.completeOperation(operationId)
    return result
  } catch (error) {
    status.failOperation(operationId, (error as Error).message)
    throw error
  }
}
```

### 7.3 Conditional Class Names

```typescript
import { cn } from "@shared/lib/cn"

// ✅ DO: Use cn() utility (clsx + tailwind-merge)
const classes = cn(
  "base-classes",
  isActive && "active-classes",
  isLarge ? "text-lg" : "text-sm",
  "hover:opacity-80 transition-opacity"
)

// ❌ DON'T: Use template literals for conditional classes
// ❌ DON'T: Duplicate tailwind classes
```

---

## 8. Troubleshooting

### 8.1 Common Issues

| Issue                              | Cause                        | Solution                                                      |
| ---------------------------------- | ---------------------------- | ------------------------------------------------------------- |
| `SharedArrayBuffer is not defined` | Missing COOP/COEP headers    | Verify vite.config.ts server.headers                          |
| `WebGL context lost`               | Too many textures/contexts   | Implement texture pooling, reduce concurrent images           |
| `OPFS not available`               | Browser doesn't support OPFS | Fallback to IndexedDB automatically                           |
| `WASM module load failed`          | Incorrect MIME type or path  | Check wasm file is served with correct headers                |
| `Out of memory`                    | Too many large images open   | Implement LRU cache eviction, reduce preview resolution       |
| `Slider laggy`                     | Too many re-renders          | Debounce store updates, use requestAnimationFrame             |
| `Dark mode flash`                  | Theme loaded after render    | Use CSS variable approach, avoid JS theme detection in render |

### 8.2 Debug Commands

```typescript
// Log current store state
console.log(useAppStore.getState())

// Subscribe to store changes
useAppStore.subscribe(state => {
  console.log("Store updated:", state)
})

// Check WebGL capabilities
const gl = canvas.getContext("webgl2")
console.log("MAX_TEXTURE_SIZE:", gl?.getParameter(gl.MAX_TEXTURE_SIZE))
console.log("MAX_RENDERBUFFER_SIZE:", gl?.getParameter(gl.MAX_RENDERBUFFER_SIZE))

// Profile render performance
// React DevTools Profiler → Record → Analyze
```

### 8.3 Getting Help

- **Documentation:** Check `/docs` folder and Storybook
- **Issues:** Search existing GitHub issues before creating new
- **Discussions:** Use GitHub Discussions for questions
- **Code Review:** Tag @maintainers for architecture decisions

---

_End of Development Guide_
