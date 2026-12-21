import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const rootPkg = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

export default defineConfig({
  envDir: '../../',
  define: {
    __APP_VERSION__: JSON.stringify(rootPkg.version),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'CineVault — Filmoteca Familiar',
        short_name: 'CineVault',
        description: 'Gestor offline-first de colección de películas, series y watch backlog',
        theme_color: '#0b0d12',
        background_color: '#0b0d12',
        display: 'standalone',
        lang: 'es',
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /\/api\/covers\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'cinevault-covers-webp-v2',
              cacheableResponse: {
                statuses: [200],
              },
              expiration: {
                maxEntries: 2500,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
          {
            urlPattern: /\/api\/.*/i,
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${process.env.PORT ?? 3002}`,
        changeOrigin: true,
      },
    },
  },
});
