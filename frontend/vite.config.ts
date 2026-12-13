import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // In development, send /api calls to the backend so the browser sees one origin (no CORS).
  server: {
    proxy: { '/api': process.env.VITE_DEV_API_TARGET ?? 'http://localhost:4000' },
  },
  preview: {
    proxy: { '/api': process.env.VITE_DEV_API_TARGET ?? 'http://localhost:4000' },
  },
})
