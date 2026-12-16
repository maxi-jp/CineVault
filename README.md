# CineVault — Filmoteca Familiar (PWA & API)

**CineVault** es una aplicación web progresiva (**PWA**) *offline-first* en español para gestionar una colección familiar de **películas y series** (físicas y digitales), su **watch backlog** (pendientes, en curso y vistas), una lista de **buscados** y el inventario de **soportes y discos duros**.

Diseñada para funcionar tanto en ordenador en red local como instalada en el móvil mediante **Tailscale**, manteniendo una caché completa en **IndexedDB (`Dexie.js`)** para consultar y editar incluso cuando no hay conexión con el servidor API.

---

## Características principales

- **Colección (Películas y Series)**:
  - Filtros y ordenación por **título**, **director**, **año**, **género**, **formato** (`UHD Blu-ray`, `Blu-ray`, `Blu-ray 3D`, `DVD`, `digital`…), **soporte / disco duro** y **propietario**.
  - Alta, edición y borrado de copias físicas o digitales (códec, calidad, notas de edición, fecha y precio).
- **Watch Backlog (Pendientes, Viendo y Vistas)**:
  - Seguimiento de películas pendientes (con fecha de añadido), películas vistas (con fecha, puntuación `0.0–10.0` y reseña) y series en curso (con última temporada/episodio visto y botón rápido `+1`).
  - Cada entrada del backlog está vinculada directamente a su ficha en la base de datos.
- **Buscados**:
  - Listas separadas para títulos **Para descargar**, **Para comprar** y **Conseguidos**, con conversión en 1 clic a la colección.
- **Base de datos y Soportes / Discos**:
  - Catálogo completo de **Películas** y **Series** (compatible con datos importados de FilmAffinity) y marcador de *fichas por completar*.
  - Vista dedicada de **Soportes y Discos**: al seleccionar cualquier disco duro o estantería se listan todas las películas y temporadas almacenadas en él.
- **Portadas y caché local WebP (`sharp`)**:
  - Escaneo inicial automático (`npm run db:fetch-covers`) mediante IMDb / TVmaze para descargar pósters y convertirlos a **WebP** en disco (`apps/api/data/covers/`), sirviéndolos siempre desde local (con caché `CacheFirst` en la PWA).
  - Tarjetas en **Base de datos** y **Colección** con la carátula difuminada en el lado derecho; en Colección se prioriza la imagen específica de la copia (URL o subida desde la galería del móvil) y, si no tiene, la de la ficha de catálogo.
- **Offline-first + Tailscale**:
  - Sincronización completa mediante `/api/sync/snapshot` y cola de mutaciones offline (`/api/sync/push`) cuando se recupera la conexión con el servidor.
  - Configurable desde **Opciones** (URL del servidor API, sincronización manual, copia de seguridad en JSON y control de versión `vX.Y.Z`).

---

## Stack tecnológico

| Capa | Tecnología | Uso |
| :--- | :--- | :--- |
| **Monorepo** | npm Workspaces (`packages/shared`, `apps/api`, `apps/web`) | Contratos Zod y tipos compartidos |
| **Base de datos** | PostgreSQL (`@electric-sql/pglite` en local / `postgres` en prod) | Persistencia embebida sin instalación o Postgres externo |
| **ORM** | Drizzle ORM | Esquema tipado y consultas SQL |
| **Backend API** | Fastify 5 + `@fastify/cors` + `@fastify/compress` + `@fastify/static` | API REST, sincronización y servicio de la PWA compilada |
| **Frontend PWA** | React 19 + Vite 6 + Tailwind CSS 4 + `vite-plugin-pwa` | Interfaz oscura cinematográfica instalable |
| **Modo Offline** | Dexie.js (IndexedDB) | Caché local y cola de cambios pendientes |
| **Tests** | Vitest | Pruebas de integración contra PGlite en memoria |

---

## Estructura del repositorio

```text
movies_db/
├── .env.example                 # Plantilla de variables de entorno
├── package.json                 # Scripts del monorepo y versión maestra (SemVer)
├── tsconfig.base.json
├── packages/
│   └── shared/                  # @movies-db/shared: esquemas Zod y constantes
└── apps/
    ├── api/                     # @movies-db/api: Fastify + Drizzle + PGlite
    │   ├── data/                # (Ignorado en Git) BD local e importaciones
    │   └── src/
    │       ├── db/              # schema.ts y client.ts
    │       ├── routes/          # crud.ts y sync.ts
    │       ├── scripts/         # import-all.ts (importador Sheet/Doc)
    │       └── __tests__/       # Tests de integración
    └── web/                     # @movies-db/web: React + Vite + Dexie PWA
        └── src/
            ├── db/              # localDb.ts (IndexedDB)
            ├── services/        # syncService.ts (offline-first)
            └── components/      # CollectionView, BacklogView, WantedView, DatabaseView, OptionsView
```

---

## Puesta en marcha

1. **Instalar dependencias**:
   ```bash
   npm install
   ```

2. **Configurar variables de entorno** (opcional, para personalizar propietarios, formatos extra o soportes físicos):
   ```bash
   cp .env.example .env
   ```

3. **Arrancar en desarrollo** (API en `:3001` + Web en `:5173`):
   ```bash
   npm run dev:api
   npm run dev:web
   ```

4. **Compilar y servir todo desde un único puerto (recomendado para Tailscale)**:
   ```bash
   npm run build
   npm start
   ```
   La API y la PWA compilada quedarán accesibles en `http://<tu-ip-tailscale>:3001`. En el móvil, abre esa URL e instala la app como PWA (*Añadir a pantalla de inicio*).

5. **Tests**:
   ```bash
   npm test
   ```

---

## Versionado

Se sigue versionado semántico `X.Y.Z` en el `package.json` raíz (mostrado en **Opciones**):
- **`Z`**: pequeños fixes o características menores.
- **`Y`**: nuevas características y fixes importantes.
- **`X`**: versiones con grandes cambios o cambios estructurales.
