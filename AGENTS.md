# AGENTS.md — CineVault Development Context

Technical context and conventions for **CineVault** (`movies_db`).

## Maintenance & Versioning Rules

1. **Semantic Versioning (`X.Y.Z`)**:
   - Single source of truth: `"version"` in root `package.json`.
   - `apps/web/vite.config.ts` injects `__APP_VERSION__` from root `package.json` at build time, displayed in `OptionsView.tsx`.
   - **Always bump `package.json` when changing the app**:
     - `Z` (`X.Y.Z+1`): small fixes or minor tweaks.
     - `Y` (`X.Y+1.0`): new features or important fixes.
     - `X` (`X+1.0.0`): major or breaking architectural changes.
2. **Living Documentation**:
   - Update `README.md` and `AGENTS.md` whenever significant changes are made to the DB schema, API routes, views, or sync/import flows.
3. **Privacy / Public Repo**:
   - **Never** commit personal data, `apps/api/data/` dumps, or local `.env` values.
   - Customizable lists (owners, extra formats, custom physical storage names) belong in `.env` (documented in `.env.example`), never hardcoded.

---

## Monorepo Architecture

- **App UI Language**: Spanish (single-language for now).
- **User Model**: Single-household use (no multi-user or auth required for now).
- **Workspaces**:
  - `packages/shared` (`@movies-db/shared`): Zod schemas (`StorageMediaInputSchema`, `MovieInputSchema`, `SeriesInputSchema`, `MovieEntryInputSchema`, `SeriesEntryInputSchema`, `WatchlistEntryInputSchema`, `WantedItemInputSchema`, `SyncMutationSchema`) and base catalogs (`FORMAT_OPTIONS`, `DIGITAL_FORMAT_OPTIONS`, `DIGITAL_QUALITY_OPTIONS`, `OWNER_OPTIONS`).
  - `apps/api` (`@movies-db/api`): Fastify 5 + Drizzle ORM + PGlite (`data/pglite`) / PostgreSQL (`DATABASE_URL`). Listens on `0.0.0.0:3002` (configurable via `PORT` in `.env`) and serves `apps/web/dist` if present.
  - `apps/web` (`@movies-db/web`): React 19 + Vite 6 + Tailwind CSS 4 + `vite-plugin-pwa` + Dexie.js (dev port `5174`).

---

## Database Schema (`apps/api/src/db/schema.ts` & `client.ts`)

1. `storage_media`: Physical shelves and hard drives (`name`, `kind`: `physical_shelf` | `hard_drive` | `other`, `capacity_label`, `notes`).
2. `movies`: Movie catalog (`legacy_id`, `title`, `sort_title`, `original_title`, `director`, `year`, `duration_min`, `country`, `genres` JSONB, `cover_url`, `filmaffinity_url`, `needs_enrichment`, `notes`).
3. `series`: Series catalog (`legacy_id`, `title`, `sort_title`, `original_title`, `start_year`, `total_seasons`, `platform`, `country`, `genres` JSONB, `cover_url`, `filmaffinity_url`, `needs_enrichment`, `notes`).
4. `episodes`: Standalone/anthology series episodes (`series_id` FK, `season_number`, `episode_number`, `title`, `sort_title`, `original_title`, `director`, `year`, `duration_min`, `cover_url`, `notes`).
5. `movie_entries`: Owned movie copies (`movie_id` FK, `format`, `storage_id` FK, `digital_format`, `digital_quality`, `edition_notes`, `legacy_notes`, `acquired_at`, `store`, `price`, `owner`, `image_url`).
6. `series_entries`: Owned series seasons (`series_id` FK, `season_label`, `season_year`, `episode_count`, `format`, `storage_id` FK, `digital_format`, `digital_quality`, `technical_notes`, `acquired_at`, `store`, `image_url`).
7. `watchlist_entries`: Watch backlog and single source of truth for watched status (`media_type`: `movie` | `series` | `episode`, `movie_id`/`series_id`/`episode_id` FK, `status`: `to_watch` | `watching` | `watched` | `dropped`, `added_at`, `watched_at`, `watched_date_text`, `rating`, `review`, `last_season`, `last_episode`, `progress_note`, `source_note`, `priority`). Legacy `movies.watched` and `series.watched_status` columns were removed in v2.0.0.
8. `wanted_items`: Wanted list (`media_type`, `movie_id`/`series_id` FK, `title`, `wanted_type`: `download` | `buy`, `fulfilled`, `notes`, `added_at`).
9. `processed_mutations`: Sync idempotency log (`client_mutation_id` PK, `entity`, `action`, `created_at`).

---

## Offline-First Flow & API

- **API Routes**:
  - `GET /api/health`
  - `GET /api/sync/snapshot` (returns all tables + `version`, supports `ETag` / `If-None-Match` `304`, backed by `onResponse` `bumpDataVersion()`)
  - `POST /api/sync/push` (idempotent via `processed_mutations`, sequentially remaps negative `tempId`s and FKs)
  - Standard CRUD (`GET`, `POST`, `PATCH /:id`, `DELETE /:id`) on `/api/storage`, `/api/movies`, `/api/series`, `/api/episodes`, `/api/movie-entries`, `/api/series-entries`, `/api/watchlist`, `/api/wanted`.
  - `GET /api/storage/:id/items` (returns `movieEntries` and `seriesEntries` for a specific storage medium).
  - `GET /api/covers/:kind/:id` (`movie` | `series` | `movie-entry` | `series-entry`): serves & caches WebP covers in `apps/api/data/covers/` via `sharp`.
  - `POST /api/covers/upload` & `GET /api/covers/uploaded/:filename`: gallery/file upload, WebP conversion, and disk serving.
  - `GET /api/movies/lookup?q=...&year=...`: metadata & poster lookup via IMDb Suggestion API + Wikipedia ES/Wikidata.
- **Client (`apps/web/src/services/syncService.ts` + `db/localDb.ts`)**:
  - Views read reactively from IndexedDB (`cinevault_offline_db`) via `useLiveQuery`. Default view is **Vista rápida** (`QuickView.tsx`, hash `#/vista-rapida`), which shows aggregated movie/series DB cards listing one row per owned copy/season (sorted by descending `acquiredAt`, including price, wanted badge, watched/rating badges, and always-visible `+ Añadir copia`/`+ Añadir temporada`).
  - Navigation uses hash routing (`apps/web/src/hooks/useHashRoute.ts`) for tabs, sub-tabs, and storage drive inspection; `useModalHistory.ts` pushes a LIFO history state for open modals/lightboxes so the browser/mobile Back button closes the topmost modal first.
  - `mutateOfflineFirst` attempts the API first (using `cinevault_api_url` in `localStorage` or same-origin); on network failure (or negative temp IDs), it applies optimistic updates to Dexie and queues the mutation in `syncQueue` with a negative `tempId` for `syncFromServer()`, which enforces strict push-before-pull using a single-flight `flushInFlight` mutex and `ETag` caching.
  - `uploadCoverFile` pre-scales images on `<canvas>` (`1200px` max, WebP `0.88`) before `POST /api/covers/upload`; `CoverImage.tsx` handles 3-stage `onError` fallback (proxy WebP → direct URL → hidden).
  - `vite.config.ts` sets `envDir: '../../'` to share the monorepo root `.env`.

---

## Importer & Cover Fetcher

- `npm run db:import` (`apps/api/src/scripts/import-all.ts`): reads exported JSONs in `apps/api/data/import/` in a single PGlite transaction, fuzzy-matches Google Doc titles (Dice-Sørensen), creates `needsEnrichment: true` stubs for unmatched titles, writes `import-report.json`, and reads `EXTRA_PHYSICAL_STORAGE` from `.env`.
- `npm run db:import-fa` (`apps/api/src/scripts/import-filmaffinity.ts`): parses FilmAffinity export (`filmaffinity_data/html/movie-ratings.html`, gitignored), normalizes Spanish leading/trailing articles + year-checked Dice-Sørensen matching, fills only empty `rating`/`watchedAt` fields on `watchlist_entries` (creating `watched` entries for matched catalog items lacking a backlog row), preserves existing non-`watched` statuses and rating conflicts, never creates stub catalog rows, supports `--dry-run`, and writes `apps/api/data/import/fa-report.json`.
- `npm run db:fetch-covers` (`apps/api/src/scripts/fetch-covers.ts`): scans movies/series missing `cover_url` via IMDb Suggestion API / TVmaze, saves `cover_url`, and caches `.webp` files in `apps/api/data/covers/`.

---

## Standard Verification

```bash
npm test
npm run build
```
