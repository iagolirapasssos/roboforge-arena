import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import velo from 'velo-lang/vite';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, sourcemap: false, minify: !process.env.VELO_WATCH },
  worker: { format: 'es' },
  plugins: [
    velo(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*', 'docs/*'],
      manifest: {
        name: 'RoboForge Arena',
        short_name: 'RoboForge',
        description: 'Build, program and compete with 3D robots in the browser.',
        theme_color: '#0f1320',
        background_color: '#0f1320',
        display: 'standalone',
        start_url: './',
        scope: './',
        lang: 'pt-BR',
        categories: ['education', 'games'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        navigateFallback: 'index.html',
        runtimeCaching: [{
          urlPattern: ({ url }) => url.pathname.endsWith('.gif'),
          handler: 'CacheFirst',
          options: { cacheName: 'docs-gifs', expiration: { maxEntries: 40 } }
        }]
      }
    })
  ]
});
