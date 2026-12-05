// API-ключ ИИ хранится ТОЛЬКО на этом устройстве, в localStorage браузера.
// Он не попадает в базу дневника, а значит — и в резервную копию (экспорт).
// Ключ нигде не выводится в консоль и не показывается целиком после сохранения.
const KEY = 'kbju.geminiKey'

export function getApiKey(): string {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}

export function setApiKey(value: string) {
  localStorage.setItem(KEY, value.trim())
  window.dispatchEvent(new Event('kbju-key-changed'))
}

export function removeApiKey() {
  localStorage.removeItem(KEY)
  window.dispatchEvent(new Event('kbju-key-changed'))
}

/** Для показа: только последние 4 символа. */
export function maskKey(k: string): string {
  if (!k) return ''
  return '••••••••' + k.slice(-4)
}
