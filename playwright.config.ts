import { defineConfig } from '@playwright/test';

// Design-system checks against the built site. Run: npm run test:ds
// Builds the site, serves it with `astro preview`, then runs tests/design-system.spec.ts.
export default defineConfig({
  testDir: 'tests',
  testMatch: /design-system\.spec\.ts$/,
  timeout: 60_000,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: process.env.DS_BASE_URL ?? 'http://localhost:4321' },
  webServer: process.env.DS_BASE_URL
    ? undefined
    : { command: 'npx astro build && npx astro preview --port 4321', url: 'http://localhost:4321', reuseExistingServer: true, timeout: 180_000 },
});
