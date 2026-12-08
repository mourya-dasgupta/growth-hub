import { execSync } from 'node:child_process';
import react from '@vitejs/plugin-react';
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
  plugins: [
    react(),
    {
      // The deploy check reads this to confirm the live page is this build.
      name: 'build-meta',
      transformIndexHtml: (html) => html.replace('</head>', `  <meta name="build" content="${sha}" />\n  </head>`),
    },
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
