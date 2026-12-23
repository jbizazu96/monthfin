import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// MonthFin admin dashboard: a private website that installs like an app (a PWA). It caches
// only its own files, never data: every number comes fresh from the admin Cloud Functions.
export default defineConfig({
  build: { chunkSizeWarningLimit: 1000 },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'logo.png', 'fonts/*.ttf'],
      manifest: {
        name: 'MonthFin Admin',
        short_name: 'MF Admin',
        description: 'MonthFin admin dashboard',
        theme_color: '#1F5F4A',
        background_color: '#F7F5F0',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        // App files only; calls to Firebase are never cached.
        globPatterns: ['**/*.{js,css,html,png,ttf}'],
        navigateFallback: '/index.html',
      },
    }),
  ],
});
