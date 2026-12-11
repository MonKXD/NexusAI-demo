import { defineConfig } from '@playwright/test';

// Runs the real Windows app shell (Electron) against a pretend ESP32. On Linux run it under xvfb-run.
export default defineConfig({
  testDir: 'e2e-desktop',
  timeout: 60_000,
  workers: 1,
  reporter: 'list',
  webServer: [{ command: 'node tools/mock-esp32.mjs normal 8095', url: 'http://127.0.0.1:8095/readings', reuseExistingServer: true }],
});
