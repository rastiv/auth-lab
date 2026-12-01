import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cloudflare()],
  resolve: {
    // Imports across folders (same in tsconfig.app.json): within a feature
    // they stay relative, so a feature can move as one piece.
    // A key matches itself plus "/…", so "@" never catches "@shared/…" or a
    // scoped package like "@cloudflare/…".
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  server: {
    // BETTER_AUTH_URL in .dev.vars points at this port; silently moving to
    // another one would make every auth request fail with "Invalid origin".
    port: 5173,
    strictPort: true,
  },
})
