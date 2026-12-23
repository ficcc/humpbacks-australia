import { defineConfig } from '@playwright/test';

const SPEED = '**/speed.spec.ts';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // GitHub's machines are smaller.
  workers: process.env.CI ? 2 : 6,
  // GitHub's computers have no graphics card, so they get longer to draw the 3D whale.
  timeout: process.env.CI ? 40_000 : 30_000,
  expect: { timeout: process.env.CI ? 10_000 : 5_000 },
  reporter: [['dot']],
  use: {
    baseURL: 'http://localhost:4173', timezoneId: 'Australia/Sydney', locale: 'en-AU',
    // Lets 3D be worked out by the processor where there is no graphics card, as on GitHub.
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'npx tsx tests/fixtures/make.ts && npm run build -- --mode e2e --outDir ../dist-e2e && npx vite preview --config site/vite.config.ts --mode e2e --outDir ../dist-e2e --port 4173 --strictPort',
    url: 'http://localhost:4173', reuseExistingServer: false, timeout: 60_000,
  },
  projects: [
    { name: 'computer', testIgnore: SPEED, use: { viewport: { width: 1280, height: 800 } } },
    { name: 'phone', testIgnore: SPEED, use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } },
    // Timed alone, once everything else has finished.
    { name: 'speed', testMatch: SPEED, dependencies: ['computer', 'phone'], workers: 1, use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } },
  ],
});
