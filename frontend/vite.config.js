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
        lang: 'es-MX',
        description:
          'Sigue tu recompensa y descubre si tu membresía Ejecutiva se paga sola.',
        theme_color: '#005DAA',
        background_color: '#F6F7F9',
        display: 'standalone',
        // En el dominio propio, el inicio es /panel. En GitHub Pages
        // (base /socioplus/) es /socioplus/panel.
        start_url: '/socioplus/panel',
        scope: '/socioplus/',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      }
    })
  ]
});
