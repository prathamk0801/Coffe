import { defineConfig } from '@playwright/test'

/** Browser tests against the production build. Run them with `npm run test:e2e`. */
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  timeout: 45_000,
  fullyParallel: true,
  // every page has seven WebGL canvases: more at once overloads the GPU and the tests time out
  workers: 2,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://localhost:4174',
    viewport: { width: 1200, height: 800 },
    channel: 'chromium',
    launchOptions: {
      args: ['--ignore-gpu-blocklist', process.platform === 'darwin' ? '--use-angle=metal' : '--enable-unsafe-swiftshader'],
    },
  },
  webServer: { command: 'npm run build && npx vite preview --port 4174 --strictPort', url: 'http://localhost:4174', reuseExistingServer: false },
})
