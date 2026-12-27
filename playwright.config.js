import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/browser',
  timeout: 20_000,
  expect: { timeout: 4_000 },
  fullyParallel: true,
  workers: 6,
  reporter: [['list']],
  use: { actionTimeout: 5_000 },
});
