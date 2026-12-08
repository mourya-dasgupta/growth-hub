import { execSync } from 'node:child_process';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

function shortSha(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD').toString().trim();
  } catch {
    return 'dev';
  }
}

const sha = shortSha();

export default defineConfig({
  base: './',
  // One ~150 kB (gzipped) bundle, precached by the service worker; splitting it buys nothing offline.
  build: { chunkSizeWarningLimit: 700 },
  plugins: [
    react(),
    {
      // The deploy check reads this to confirm the live page is this build.
      name: 'build-meta',
      transformIndexHtml: (html) => html.replace('</head>', `  <meta name="build" content="${sha}" />\n  </head>`),
    },
    VitePWA({
      // The app decides when to apply an update (src/lib/pwa.ts), never mid-edit.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'Growth Hub',
        short_name: 'Growth Hub',
        description: 'A private daily log, scored out of 10.',
        display: 'standalone',
        start_url: './',
        scope: './',
        theme_color: '#0b0c10',
        background_color: '#0b0c10',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  define: {
    __BUILD_SHA__: JSON.stringify(sha),
    __BUILD_TIME__: JSON.stringify(Date.now()),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    env: { TZ: 'Asia/Kolkata' },
  },
});
