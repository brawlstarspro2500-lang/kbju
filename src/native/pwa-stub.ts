// Заглушка вместо service worker для сборки приложения (IPA): обновления там — новая установка.
import { useState } from 'react'

export function useRegisterSW(_opts?: unknown) {
  const [needRefresh, setNeedRefresh] = useState(false)
  return { needRefresh: [needRefresh, setNeedRefresh] as const, updateServiceWorker: async (_reload?: boolean) => {} }
}
