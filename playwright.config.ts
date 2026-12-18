import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: 'landing.spec.ts',
  workers: 2,
  timeout: 30000,
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  use: { baseURL: 'http://127.0.0.1:4198', reducedMotion: 'reduce' },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js build --outDir .e2e && node node_modules/vite/bin/vite.js preview --outDir .e2e --host 127.0.0.1 --port 4198 --strictPort --bypass-lock',
    env: { TURNSTILE_SITE_KEY:'mock', WAITLIST_ENDPOINT:'https://gravis-mock.example.org/waitlist' },
    url: 'http://127.0.0.1:4198/',
    reuseExistingServer: false,
  },
})
