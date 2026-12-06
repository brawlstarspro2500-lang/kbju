/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Адрес на GitHub Pages: https://<логин>.github.io/kbju/
// Не меняйте base/scope после установки на iPhone — иначе это будет «другое» приложение.
const BASE = '/kbju/'

// `vite build --mode app` — сборка для iPhone-приложения (Capacitor): другой путь, без service worker, в папку dist-app.
export default defineConfig(({ mode }) => {
  const native = mode === 'app'
  return {
  base: native ? './' : BASE,
  build: native ? { outDir: 'dist-app' } : {},
  // В приложении service worker не нужен: подменяем виртуальный модуль PWA пустой заглушкой
  resolve: native ? { alias: { 'virtual:pwa-register/react': fileURLToPath(new URL('./src/native/pwa-stub.ts', import.meta.url)) } } : {},
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '0.0.0'),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    __NATIVE__: JSON.stringify(native),
  },
  plugins: [
    react(),
    ...(native ? [] : [VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'icon.svg'],
      manifest: {
        id: BASE,
        name: 'КБЖУ — дневник питания',
        short_name: 'КБЖУ',
        description: 'Личный дневник калорий, белков, жиров и углеводов',
        lang: 'ru',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f2f2f7',
        theme_color: '#f2f2f7',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        navigateFallback: BASE + 'index.html',
      },
    })]),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  }
})
