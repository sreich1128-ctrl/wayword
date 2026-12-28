// Smoke checks run on every push (.github/workflows/checks.yml). Run on the Mac: npm run smoke
import { defineConfig } from '@playwright/test';

const PORT = 5181; // not 5180, so it never clashes with the dev server
export default defineConfig({
  testDir: 'tests',
  testMatch: 'smoke.spec.mjs',
  retries: process.env.CI ? 1 : 0, // one retry absorbs a slow machine; a real break fails twice
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: `http://localhost:${PORT}`, serviceWorkers: 'block' },
  // Every check runs twice: at phone size, and at laptop size where the computer layout shows (ADR 0002).
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'computer', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: { command: `npx --yes serve -l ${PORT} .`, url: `http://localhost:${PORT}`, reuseExistingServer: false, timeout: 60_000 },
});
