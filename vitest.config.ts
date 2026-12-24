import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: { 'nuxt/kit': resolve(import.meta.dirname, 'tests/nuxtKit.ts') },
  },
  test: { testTimeout: 10_000, hookTimeout: 30_000 },
})
