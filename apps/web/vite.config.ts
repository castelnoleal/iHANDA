import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import app from './app.config.json' with { type: 'json' };

export default defineConfig({
  base: './', // relative, so the same build works at any URL and inside an instApped package
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  worker: { format: 'es' },
  plugins: [
    react(),
    { name: 'app-name', transformIndexHtml: (h) => h.replaceAll('%NAME%', app.name).replaceAll('%DESC%', app.description) },
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      manifest: {
        name: app.name, short_name: app.shortName, description: app.description,
        start_url: './', scope: './', display: 'standalone', background_color: '#EDF1F2', theme_color: '#EDF1F2', lang: 'en',
        categories: ['weather'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // Only the app itself is precached. Weather lives in IndexedDB with its timestamps, never in an opaque HTTP cache.
      workbox: { globPatterns: ['**/*.{js,mjs,css,html,woff2,json,png,svg}'], maximumFileSizeToCacheInBytes: 3_000_000, cleanupOutdatedCaches: true, globIgnores: ['config.json'], importScripts: ['sw-notify.js'], navigateFallbackDenylist: [/\/api\//] },
    }),
  ],
});
