import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Base del despliegue: '/socioplus/' en GitHub Pages (por defecto), '/'
// en el dominio propio o en la VM. Se lee de VITE_BASE para que el
// manifiesto (start_url/scope) siempre coincida con la base del build.
const base = process.env.VITE_BASE || '/socioplus/';

export default defineConfig({
  base,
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
        start_url: `${base}panel`,
        scope: base,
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
