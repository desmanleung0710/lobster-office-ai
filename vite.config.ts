import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/apple-touch-icon.png',
        'assets/office-hq.jpg',
        'assets/avatar-pm.jpg',
        'assets/avatar-arch.jpg',
        'assets/avatar-coder.jpg',
        'assets/avatar-research.jpg',
        'assets/avatar-qa.jpg',
        'assets/chibi-pm.png',
        'assets/chibi-arch.png',
        'assets/chibi-coder.png',
        'assets/chibi-research.png',
        'assets/chibi-qa.png',
        'assets/room-overview.jpg',
        'assets/room-pm.jpg',
        'assets/room-arch.jpg',
        'assets/room-coder.jpg',
        'assets/room-res.jpg',
        'assets/room-qa.jpg',
        'assets/room-meeting.jpg',
        'assets/room-lounge.jpg',
      ],
      manifest: {
        name: 'AI 團隊辦公室 — Lobster Office',
        short_name: 'AI 團隊辦公室',
        description: '3D 建築切面多 AI 群組自主開發總部，支援 Windows 與 Android 即時雲端同步。',
        theme_color: '#0c1020',
        background_color: '#090c18',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        lang: 'zh-Hant',
        icons: [
          {
            src: './icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: './icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,jpg,webp,svg,woff2}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: null,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  test: {
    environment: 'node',
    globals: true,
  },
});
