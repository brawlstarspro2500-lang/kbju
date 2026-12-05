import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Иконки генерируются один раз командой: npm run icons
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    apple: { sizes: [180], padding: 0, resizeOptions: { background: '#34c759' } },
    maskable: { sizes: [512], padding: 0, resizeOptions: { background: '#34c759' } },
  },
  images: ['public/icon.svg'],
})
