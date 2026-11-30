import { defineConfig } from 'vite'

// Dev/preview servers: fall back to the next free port instead of dying on a
// conflict, and print a clear message when the preferred port is taken.
export default defineConfig({
  server: {
    port: 5199,
    strictPort: false,
    host: true,
  },
  preview: {
    port: 4199,
    strictPort: false,
    host: true,
  },
})
