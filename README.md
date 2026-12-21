# CineVault — Family Movie & Series Collection Manager (PWA & API)

**CineVault** is an offline-first **Progressive Web Application (PWA)** (UI in Spanish) for managing a family collection of **movies and TV series** (physical and digital), a **watch backlog** (to watch, watching, watched), a **wanted list**, and a **storage media / hard drive inventory**.

Designed to run both on a home PC/server and installed on mobile via **Tailscale**, caching the entire library locally in **IndexedDB (`Dexie.js`)** so you can browse and edit even when the API server is unreachable.

---

## Key Features

- **Quick View (Default Tab — `#/vista-rapida`)**:
  - Aggregated movie/series DB cards displaying a top-left poster with metadata, full-width rows per owned copy/season (sorted by descending date, including price and clickable storage link), wanted/watched/rating badges, collapsible filters, and quick actions (`+ Añadir copia` / `+ Añadir temporada`, `Buscados`, and `Backlog`).
- **Collection (Movies & Series)**:
  - Filter and sort by **title**, **director**, **year**, **genre**, **format** (`UHD Blu-ray`, `Blu-ray`, `Blu-ray 3D`, `DVD`, `digital`, etc.), **storage medium / hard drive**, and **owner**.
  - Create, edit, and delete physical or digital copies (codec, quality, edition notes, purchase date, and price).
- **Watch Backlog (To Watch, Watching, Watched)**:
  - **Single source of truth** for watched status across all views (legacy `movies.watched` and `series.watched_status` columns were removed in `v2.0.0`).
  - Track movies to watch (with added date), watched movies (with watched date, `0.0–10.0` rating, and review), and in-progress series (with last season/episode watched, quick `+1` episode, and *season complete* buttons).
  - Every backlog entry is linked directly to its corresponding catalog record in the database.
- **Wanted List**:
  - Separate lists for **To Download**, **To Buy**, and **Fulfilled**, with one-click conversion into the collection.
- **Database & Storage Media Inspector**:
  - Full **Movies** and **Series** catalog (compatible with FilmAffinity exports) with a *needs enrichment* flag.
  - Optional metadata auto-fill (`IMDb` + `Wikidata/Wikipedia`) in the movie edit modal (enabled from **Options**), with **Fill empty fields only** vs **Overwrite all** conflict resolution.
  - Dedicated **Storage & Drives** view: clicking any hard drive or shelf lists all movies and series seasons stored on it.
- **Cover Art & Local WebP Cache (`sharp`)**:
  - Batch initial poster scanner (`npm run db:fetch-covers`) using IMDb / TVmaze to download posters and convert them to **WebP** on disk (`apps/api/data/covers/`), served locally (with `CacheFirst` Workbox caching in the PWA).
  - **Database** and **Collection** cards render a full-card blurred cover background plus a sharp left-side poster; Collection entries prioritize their own specific image (URL or uploaded from mobile gallery) and fall back to the catalog cover.
- **Offline-First + Tailscale + Mobile Back Navigation**:
  - Full snapshot sync via `/api/sync/snapshot` and offline mutation queue (`/api/sync/push`) when reconnecting to the server.
  - Hash-based routing (`#/vista-rapida`, `#/coleccion`, `#/backlog`, `#/buscados`, `#/base-de-datos`, `#/opciones`) with sub-tab and drive-inspector history, plus LIFO modal history handling so the mobile Back button closes open forms/lightboxes before navigating back.
  - Configurable in **Options** (API server URL, manual sync, JSON backup export, DB ID display toggle, optional catalog delete toggle, and `vX.Y.Z` version badge).

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Monorepo** | npm Workspaces (`packages/shared`, `apps/api`, `apps/web`) | Shared Zod contracts and TypeScript types |
| **Database** | PostgreSQL (`@electric-sql/pglite` locally / `postgres` in prod) | Zero-install embedded Postgres or external Postgres |
| **ORM** | Drizzle ORM | Type-safe schema and SQL queries |
| **Backend API** | Fastify 5 + `@fastify/cors` + `@fastify/compress` + `@fastify/static` | REST API, sync, WebP cover cache, and static PWA serving |
| **Frontend PWA** | React 19 + Vite 6 + Tailwind CSS 4 + `vite-plugin-pwa` | Dark cinema-themed installable PWA |
| **Offline Engine** | Dexie.js (IndexedDB) | Local-first cache and offline mutation queue |
| **Tests** | Vitest | Integration tests against in-memory PGlite |

---

## Repository Structure

```text
movies_db/
├── .env.example                 # Environment variable template
├── package.json                 # Workspace scripts & master SemVer version
├── tsconfig.base.json
├── packages/
│   └── shared/                  # @movies-db/shared: Zod schemas & base catalogs
└── apps/
    ├── api/                     # @movies-db/api: Fastify + Drizzle + PGlite
    │   ├── data/                # (Git-ignored) local DB, covers & imports
    │   └── src/
    │       ├── db/              # schema.ts & client.ts
    │       ├── routes/          # crud.ts, sync.ts & covers.ts
    │       ├── scripts/         # import-all.ts & fetch-covers.ts
    │       └── __tests__/       # Integration tests
    └── web/                     # @movies-db/web: React + Vite + Dexie PWA
        └── src/
            ├── db/              # localDb.ts (IndexedDB)
            ├── services/        # syncService.ts (offline-first)
            └── components/      # CollectionView, BacklogView, WantedView, DatabaseView, OptionsView, etc.
```

---

## Getting Started

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables** (optional, for custom port, owners, extra formats, or physical storage names):
   ```bash
   cp .env.example .env
   ```

3. **Run in development** (API on `:3002` + Web on `:5174`):
   ```bash
   npm run dev:api
   npm run dev:web
   ```

4. **Build & serve from a single port (recommended for Tailscale)**:
   ```bash
   npm run build
   npm start
   ```
   The API and built PWA will be served at `http://<your-tailscale-ip>:3002` (or via `tailscale serve --bg --https=8443 3002` for HTTPS PWA installation on mobile).

5. **Run tests**:
   ```bash
   npm test
   ```

---

## Versioning

Uses Semantic Versioning `X.Y.Z` in the root `package.json` (displayed in **Options**):
- **`Z`**: small fixes or minor tweaks.
- **`Y`**: new features and important fixes.
- **`X`**: major or architectural changes.
