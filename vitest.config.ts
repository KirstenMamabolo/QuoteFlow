import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'server/test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/core/src/**', 'server/src/**'],
      exclude: ['server/src/index.ts', 'server/src/seed.ts'],
    },
  },
});
