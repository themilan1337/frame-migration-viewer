import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import katexPlugin from './vite-plugin-katex.ts'

// base './' makes every asset URL relative, so dist/ opens from any sub-path
// (GitHub Pages project sites, a folder on a drive, an unpacked zip).
export default defineConfig({
  base: './',
  plugins: [katexPlugin(), react(), tailwindcss()],
  // One bundle of about 180 kB gzipped (React, Radix, Motion); acceptable for a single page.
  build: { chunkSizeWarningLimit: 1000 },
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
})
