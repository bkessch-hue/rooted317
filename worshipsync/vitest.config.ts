import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    server: { deps: { external: ['node:sqlite'] } }
  },
  resolve: { alias: { '@shared': new URL('./src/shared', import.meta.url).pathname } }
})
