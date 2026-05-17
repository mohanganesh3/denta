import { defineConfig } from 'vitest/config'
import path from 'node:path'

// Make sure tests use a separate DB file so they never collide with a
// running dev server.
process.env.DENTA_DB_PATH = process.env.DENTA_DB_PATH
  || path.resolve(process.cwd(), 'var', 'denta-test.sqlite')
process.env.DENTA_RESET = '1'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts', '../../tests/agent/**/*.spec.ts'],
    testTimeout: 10_000,
    fileParallelism: false,
    pool: 'forks',
    poolOptions: {
      forks: { singleFork: true },
    },
  },
  resolve: {
    alias: [
      { find: /^sqlite$/, replacement: 'node:sqlite' },
    ],
  },
  ssr: {
    external: ['node:sqlite'],
  },
})
