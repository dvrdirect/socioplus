import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Base para el despliegue de pruebas en GitHub Pages (https://dvrdirect.github.io/socioplus/).
  // Para el dominio propio en producción, cambiar a '/'.
  base: '/socioplus/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'SocioPlus',
        short_name: 'SocioPlus',
        description:
          'Controla tus gastos de Costco, mide el ROI de tu membresía y sigue tu 2% Ejecutivo.',
        theme_color: '#0E6B4F',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/socioplus/',
        scope: '/socioplus/',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' }
        ]
      }
    })
  ]
});
