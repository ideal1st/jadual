import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'logo-smpit.png', 'logo-tdp.png', 'logo-ks.png'],
      manifest: {
        name: 'KS Scheduler — Jadwal Pelajaran SMP-TDP',
        short_name: 'KS Scheduler',
        description: 'Penyusun jadwal pelajaran SMP-TDP Pesantren Kampung Santri',
        theme_color: '#1e4d3b',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '.',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
  worker: { format: 'es' },
});
