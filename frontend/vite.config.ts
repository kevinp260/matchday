import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      devOptions: {
        // Off by default -- the service worker only runs in production
        // builds otherwise, which makes it untestable against `npm run dev`.
        enabled: true,
      },
      manifest: {
        name: 'Matchday',
        short_name: 'Matchday',
        description:
          "Run an amateur football team -- fixtures, RSVPs, squads, tactics and ratings.",
        start_url: '/',
        display: 'standalone',
        background_color: '#f4f6f9',
        theme_color: '#2c6fd1',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: '/icons/apple-touch-icon.png',
            sizes: '180x180',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
    }),
  ],
  server: {
    proxy: {
      '/api': { target: 'http://localhost:8001', changeOrigin: true },
      '/accounts': { target: 'http://localhost:8001', changeOrigin: true },
    },
  },
})
