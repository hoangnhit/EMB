# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   └── api-server/         # Express API server
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts (single workspace package)
│   └── src/                # Individual .ts scripts, run via `pnpm --filter @workspace/scripts run <script>`
├── pnpm-workspace.yaml     # pnpm workspace (artifacts/*, lib/*, lib/integrations/*, scripts)
├── tsconfig.base.json      # Shared TS options (composite, bundler resolution, es2022)
├── tsconfig.json           # Root TS project references
└── package.json            # Root package with hoisted devDeps
```

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all packages as project references. This means:

- **Always typecheck from the root** — run `pnpm run typecheck` (which runs `tsc --build --emitDeclarationOnly`). This builds the full dependency graph so that cross-package imports resolve correctly. Running `tsc` inside a single package will fail if its dependencies haven't been built yet.
- **`emitDeclarationOnly`** — we only emit `.d.ts` files during typecheck; actual JS bundling is handled by esbuild/tsx/vite...etc, not `tsc`.
- **Project references** — when package A depends on package B, A's `tsconfig.json` must list B in its `references` array. `tsc --build` uses this to determine build order and skip up-to-date packages.

## Root Scripts

- `pnpm run build` — runs `typecheck` first, then recursively runs `build` in all packages that define it
- `pnpm run typecheck` — runs `tsc --build --emitDeclarationOnly` using project references

## Packages

### `artifacts/api-server` (`@workspace/api-server`)

Express 5 API server. Routes live in `src/routes/` and use `@workspace/api-zod` for request and response validation and `@workspace/db` for persistence.

- Entry: `src/index.ts` — reads `PORT`, starts Express
- App setup: `src/app.ts` — mounts CORS, JSON/urlencoded parsing, routes at `/api`
- Routes: `src/routes/index.ts` mounts sub-routers; `src/routes/health.ts` exposes `GET /health` (full path: `/api/health`)
- Depends on: `@workspace/db`, `@workspace/api-zod`
- `pnpm --filter @workspace/api-server run dev` — run the dev server
- `pnpm --filter @workspace/api-server run build` — production esbuild bundle (`dist/index.cjs`)
- Build bundles an allowlist of deps (express, cors, pg, drizzle-orm, zod, etc.) and externalizes the rest

### `lib/db` (`@workspace/db`)

Database layer using Drizzle ORM with PostgreSQL. Exports a Drizzle client instance and schema models.

- `src/index.ts` — creates a `Pool` + Drizzle instance, exports schema
- `src/schema/index.ts` — barrel re-export of all models
- `src/schema/<modelname>.ts` — table definitions with `drizzle-zod` insert schemas (no models definitions exist right now)
- `drizzle.config.ts` — Drizzle Kit config (requires `DATABASE_URL`, automatically provided by Replit)
- Exports: `.` (pool, db, schema), `./schema` (schema only)

Production migrations are handled by Replit when publishing. In development, we just use `pnpm --filter @workspace/db run push`, and we fallback to `pnpm --filter @workspace/db run push-force`.

### `lib/api-spec` (`@workspace/api-spec`)

Owns the OpenAPI 3.1 spec (`openapi.yaml`) and the Orval config (`orval.config.ts`). Running codegen produces output into two sibling packages:

1. `lib/api-client-react/src/generated/` — React Query hooks + fetch client
2. `lib/api-zod/src/generated/` — Zod schemas

Run codegen: `pnpm --filter @workspace/api-spec run codegen`

### `lib/api-zod` (`@workspace/api-zod`)

Generated Zod schemas from the OpenAPI spec (e.g. `HealthCheckResponse`). Used by `api-server` for response validation.

### `lib/api-client-react` (`@workspace/api-client-react`)

Generated React Query hooks and fetch client from the OpenAPI spec (e.g. `useHealthCheck`, `healthCheck`).

### `artifacts/thread-color` (`@workspace/thread-color`)

React + Vite frontend for GINGKO & Danh tường brand embroidery thread color lookup. Routes:
- `/` — Home: search thread codes (single/compare/scan modes), chart photo highlighting
  - Brand filter: "Tất cả" (all), "GINGKO", "Danh tường"
  - Danh tường section: 75 columns of thread codes (1828 total), grouped into sections of 5 columns, with search/filter
  - Data: `src/data/threads.ts` (GINGKO), `src/data/danhtuong-threads.ts` (Danh tường, 75 columns)
- `/fabrics` — Fabric catalog: external image URLs served via proxy, CRUD from DB
- `/viewer` — Embroidery file viewer: upload .pes/.dst files and render stitches on canvas
  - DST parser: custom implementation from manthrax/DSTLoader.js bit spec (1,3,9,27,81 ternary encoding)
  - PES parser: parses PEC block (offset at byte 8), stitch data at PEC+528, signed7/signed12 encoding
  - Canvas renderer: zoom/pan, multi-color segments, drag support, touch pinch-zoom

OCR AI Vision feature:
  - `POST /api/ocr-image` — sends thread chart photo to GPT vision, returns column-organized codes (no positions)
  - Client-side `chartDetector.ts` detects swatch column positions and boundaries via pixel analysis
  - Labels rendered as draggable HTML elements overlaid on the image (not burned into canvas)
  - User can drag any label to reposition it after OCR detection
  - Debug mode shows column bounds, swatch boxes, and match lines

Chart badge offsets:
  - Positions of digital badge overlays on chart photos are stored server-side in `chart_offsets` table (PostgreSQL)
  - Admin (unlocked via password `2025`) can drag badges to calibrate positions; changes save to server with 500ms debounce
  - All users load badge positions from server, ensuring consistent display across devices
  - PUT/DELETE routes require `X-Admin-Password` header for authorization
  - Chart images: high-res photos from GINGKO brand catalog (ABCDE, FGHIJ, KLMNO, UVWXY), PT chart uses original image

Lock/unlock feature:
  - `LockContext.tsx` with password `2025`, stored in sessionStorage
  - Lock icon button in top-right corner (below theme toggle)
  - When locked: chart drag disabled, fabrics add/edit/delete hidden, chart lock/reset buttons hidden
  - When unlocked: admin can drag badges, manage fabrics, and use chart editing tools

API endpoints used: `GET /api/fabrics`, `POST/PUT/DELETE /api/fabrics/:id`, `GET /api/proxy-image?url=<encoded>`, `POST /api/ocr-image`, `GET /api/chart-offsets`, `PUT/DELETE /api/chart-offsets/:chartId`

Deployment:
  - Target: `autoscale` — API server serves both API routes and frontend static files in production
  - Build: `pnpm --filter @workspace/thread-color run build && pnpm --filter @workspace/api-server run build`
  - Run: `NODE_ENV=production node artifacts/api-server/dist/index.cjs`
  - In production, `app.ts` serves `artifacts/thread-color/dist/` as static files with SPA fallback

### `scripts` (`@workspace/scripts`)

Utility scripts package. Each script is a `.ts` file in `src/` with a corresponding npm script in `package.json`. Run scripts via `pnpm --filter @workspace/scripts run <script>`. Scripts can import any workspace package (e.g., `@workspace/db`) by adding it as a dependency in `scripts/package.json`.
