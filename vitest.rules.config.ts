import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false, // test files share one emulator database
    include: ['rules-tests/**/*.test.ts'],
    testTimeout: 30000,
    hookTimeout: 30000,
    // Load the rules library and Firebase through the same module system so they share one app registry.
    server: { deps: { inline: [/@firebase\/rules-unit-testing/, /^firebase/, /@firebase\//] } },
  },
});
