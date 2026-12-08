import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import katexPlugin from './vite-plugin-katex.ts'

// base './' makes every asset URL relative, so dist/ opens from any sub-path
// (GitHub Pages project sites, a folder on a drive, a zip a professor unpacks).
export default defineConfig({
  base: './',
  plugins: [katexPlugin(), react(), tailwindcss()],
  // Recharts and Motion make one ~290 kB (gzip) bundle; acceptable for a single deliverable page.
  build: { chunkSizeWarningLimit: 1000 },
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
})
