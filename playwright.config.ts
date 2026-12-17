import { defineConfig } from '@playwright/test';

// Set PLAYWRIGHT_CHROMIUM_PATH only on machines where the browser is pre-installed.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

export default defineConfig({
  testDir: 'e2e',
  reporter: 'list',
  globalSetup: './e2e/global-setup.ts',
  workers: 2,
  // The local emulator is sometimes slow when many tests run at once: wait longer, retry once, and the report lists retried tests as flaky.
  expect: { timeout: 10_000 },
  retries: 1,
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
    // A fake camera and plain (not .local) network addresses, so two test browsers can pass live video to each other.
    launchOptions: { ...(executablePath ? { executablePath } : {}), args: [...(executablePath ? ['--no-sandbox'] : []), '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-features=WebRtcHideLocalIpsWithMdns'] },
  },
  webServer: [
    {
      // Local Firebase emulator: fake accounts and data, nothing real is touched.
      command: 'npx firebase emulators:start --only auth,firestore --project demo-nexus',
      url: 'http://127.0.0.1:8081',
      reuseExistingServer: true,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
      timeout: 120_000,
    },
    {
      // Pretend ESP32 on the local Wi-Fi path (demo data only).
      command: 'node tools/mock-esp32.mjs normal 8080',
      url: 'http://127.0.0.1:8080/readings',
      reuseExistingServer: true,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 3_000 },
    },
    {
      // A second pretend ESP32, so the phone and laptop test runs never change each other's readings.
      command: 'node tools/mock-esp32.mjs normal 8090',
      url: 'http://127.0.0.1:8090/readings',
      reuseExistingServer: true,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 3_000 },
    },
    {
      command: 'npx vite build --mode e2e && npx vite preview --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 } } },
    { name: 'laptop', use: { viewport: { width: 1280, height: 800 } } },
  ],
});
