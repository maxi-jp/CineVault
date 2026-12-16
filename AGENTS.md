# AGENTS.md — Contexto de desarrollo de CineVault

Este archivo mantiene el contexto técnico y las convenciones del proyecto **CineVault** (`movies_db`) para cualquier sesión de desarrollo asistido.

## Reglas de mantenimiento de contexto y versionado

1. **Control de versiones (`X.Y.Z`)**:
   - La fuente única de verdad es `"version"` en el `package.json` raíz.
   - `apps/web/vite.config.ts` inyecta `__APP_VERSION__` desde `package.json` en tiempo de build y se muestra en `OptionsView.tsx`.
   - **Incrementa siempre la versión en `package.json` cuando cambies la app**:
     - `Z` (`X.Y.Z+1`): pequeños fixes o mejoras menores.
     - `Y` (`X.Y+1.0`): nuevas funcionalidades o fixes importantes.
     - `X` (`X+1.0.0`): cambios mayores o de arquitectura.
2. **Documentación viva**:
   - Actualiza `README.md` y `AGENTS.md` cada vez que se hagan cambios importantes en el esquema, rutas API, vistas o flujos de sincronización/importación.
3. **Privacidad / Repo público**:
   - **Nunca** incluir datos personales reales, dumps de `apps/api/data/` ni valores del `.env` local en código o commits.
   - Cualquier lista personalizable (propietarios, formatos extra, soportes físicos propios) debe ir en `.env` (documentado en `.env.example`), nunca hardcodeada.

---

## Arquitectura del Monorepo

- **Idioma de la app**: Español (sin i18n de momento).
- **Usuario**: Uso familiar único (sin multi-usuario ni autenticación obligatoria por ahora).
- **Workspaces**:
  - `packages/shared` (`@movies-db/shared`): esquemas Zod (`StorageMediaInputSchema`, `MovieInputSchema`, `SeriesInputSchema`, `MovieEntryInputSchema`, `SeriesEntryInputSchema`, `WatchlistEntryInputSchema`, `WantedItemInputSchema`, `SyncMutationSchema`) y catálogos base (`FORMAT_OPTIONS`, `DIGITAL_FORMAT_OPTIONS`, `DIGITAL_QUALITY_OPTIONS`, `OWNER_OPTIONS`).
  - `apps/api` (`@movies-db/api`): Fastify 5 + Drizzle ORM + PGlite (`data/pglite`) / PostgreSQL (`DATABASE_URL`). Escucha en `0.0.0.0:3002` (configurable vía `PORT` en `.env`) y sirve `apps/web/dist` si existe.
  - `apps/web` (`@movies-db/web`): React 19 + Vite 6 + Tailwind CSS 4 + `vite-plugin-pwa` + Dexie.js.

---

## Esquema de Base de Datos (`apps/api/src/db/schema.ts` & `client.ts`)

1. `storage_media`: Soportes físicos y discos duros (`name`, `kind`: `physical_shelf` | `hard_drive` | `other`, `capacity_label`, `notes`).
2. `movies`: Catálogo de películas (`legacy_id`, `title`, `original_title`, `director`, `year`, `duration_min`, `country`, `genres` JSONB, `watched`, `cover_url`, `filmaffinity_url`, `needs_enrichment`, `notes`).
3. `series`: Catálogo de series (`legacy_id`, `title`, `original_title`, `start_year`, `total_seasons`, `platform`, `country`, `genres` JSONB, `watched_status`: `no` | `in_progress` | `yes`, `cover_url`, `filmaffinity_url`, `needs_enrichment`, `notes`).
4. `movie_entries`: Copias de películas en colección (`movie_id` FK, `format`, `storage_id` FK, `digital_format`, `digital_quality`, `edition_notes`, `legacy_notes`, `acquired_at`, `store`, `price`, `owner`, `image_url`).
5. `series_entries`: Temporadas de series en colección (`series_id` FK, `season_label`, `episode_count`, `format`, `storage_id` FK, `digital_format`, `digital_quality`, `technical_notes`, `acquired_at`, `store`, `image_url`).
6. `watchlist_entries`: Watch backlog (`media_type`: `movie` | `series`, `movie_id`/`series_id` FK, `status`: `to_watch` | `watching` | `watched` | `dropped`, `added_at`, `watched_at`, `watched_date_text`, `rating`, `review`, `last_season`, `last_episode`, `progress_note`, `source_note`, `priority`).
7. `wanted_items`: Buscados (`media_type`, `movie_id`/`series_id` FK, `title`, `wanted_type`: `download` | `buy`, `fulfilled`, `notes`, `added_at`).

---

## Flujo Offline-First y API

- **Rutas API**:
  - `GET /api/health`
  - `GET /api/sync/snapshot` (devuelve todas las tablas + `version`)
  - `POST /api/sync/push` (procesa `mutations` en cola desde clientes offline)
  - CRUD estándar (`GET`, `POST`, `PATCH /:id`, `DELETE /:id`) en `/api/storage`, `/api/movies`, `/api/series`, `/api/movie-entries`, `/api/series-entries`, `/api/watchlist`, `/api/wanted`.
  - `GET /api/storage/:id/items` (devuelve `movieEntries` y `seriesEntries` de un soporte concreto).
  - `GET /api/covers/:kind/:id` (`movie` | `series` | `movie-entry` | `series-entry`): sirve y cachea portadas en WebP en `apps/api/data/covers/` usando `sharp`.
  - `POST /api/covers/upload` y `GET /api/covers/uploaded/:filename`: subida desde galería/archivo, conversión a WebP y servicio desde disco.
- **Cliente (`apps/web/src/services/syncService.ts` + `db/localDb.ts`)**:
  - Todas las vistas leen reactivamente de IndexedDB (`useLiveQuery`).
  - `mutateOfflineFirst` intenta primero contra la API (usando `cinevault_api_url` en `localStorage` o mismo origen); si falla por red, aplica el cambio optimista en Dexie y lo encola en `syncQueue` para enviarlo en el siguiente `syncFromServer()`.
  - Nota: en `vite.config.ts`, `envDir` apunta a `../../` para compartir el `.env` de la raíz del monorepo.

---

## Importador (`apps/api/src/scripts/import-all.ts`)

- Lee los JSON exportados en `apps/api/data/import/` (`tab_peliculas.json`, `tab_bd_pelis.json`, `tab_series.json`, `tab_bd_series.json`, `tab_tipos.json`, `watchlist_body.json`).
- Ejecuta toda la carga en una única transacción PGlite.
- Resuelve títulos del Google Doc mediante normalización + similitud Dice-Sørensen; si no hay coincidencia crea una ficha básica con `needsEnrichment: true` y genera `apps/api/data/import/import-report.json`.
- Lee `EXTRA_PHYSICAL_STORAGE` del `.env` raíz para clasificar ubicaciones físicas personalizadas.
- `npm run db:fetch-covers` (`apps/api/src/scripts/fetch-covers.ts`): escanea películas y series sin `cover_url` usando IMDb Suggestion API / TVmaze, guarda la URL y genera el `.webp` local en `apps/api/data/covers/`.

---

## Verificación estándar tras cambios

```bash
npm test
npm run build
```
