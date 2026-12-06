import type { CapacitorConfig } from '@capacitor/cli'

// Нативная оболочка (IPA) вокруг того же веб-приложения. Сборка для неё — `npm run build:app` в папку dist-app.
const config: CapacitorConfig = {
  appId: 'com.kbju.diary.pzpcaq',
  appName: 'КБЖУ',
  webDir: 'dist-app',
  ios: { contentInset: 'never', backgroundColor: '#0a0c11' },
}

export default config
