import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // "prompt": quem está preenchendo uma coleta não perde a tela por causa de uma atualização.
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,png,glb}', '**/archivo-latin-wdth-normal*.woff2'], navigateFallback: '/index.html' },
      manifest: {
        name: 'Elite Leitera: coleta de leite',
        short_name: 'Coleta de Leite',
        description: 'Registro de rotas e coletas de leite, com ou sem internet.',
        lang: 'pt-BR',
        start_url: '/',
        display: 'standalone',
        background_color: '#173a94',
        theme_color: '#173a94',
        icons: [
          { src: '/icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icone-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
