/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  test: {
    include: ['test/**/*.test.ts'],
  },
});
