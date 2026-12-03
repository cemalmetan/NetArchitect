import path from 'node:path'
import { defineConfig } from 'vitest/config'

// Front-end unit tests (pure helpers under resources/js). Kept apart from vite.config.ts so the
// Laravel and Tailwind plugins are not loaded for tests.
export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './resources/js') },
  },
  test: {
    include: ['tests/js/**/*.test.ts'],
    environment: 'node',
  },
})
