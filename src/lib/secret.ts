// API-ключи ИИ хранятся ТОЛЬКО на этом устройстве, в localStorage браузера — у каждого провайдера свой.
// Они не попадают в базу дневника, а значит — и в резервную копию (экспорт).
// Ключ нигде не выводится в консоль и не показывается целиком после сохранения.
import type { ProviderId } from '../settings/prefs'

const LEGACY_GEMINI = 'kbju.geminiKey'
const keyName = (p: ProviderId) => `kbju.key.${p}`

export function getApiKey(p: ProviderId = 'gemini'): string {
  try {
    const v = localStorage.getItem(keyName(p))
    if (v) return v
    // Ключ Gemini раньше хранился под другим именем — переносим.
    if (p === 'gemini') {
      const old = localStorage.getItem(LEGACY_GEMINI)
      if (old) {
        localStorage.setItem(keyName('gemini'), old)
        localStorage.removeItem(LEGACY_GEMINI)
        return old
      }
    }
    return ''
  } catch {
    return ''
  }
}

export function setApiKey(value: string, p: ProviderId = 'gemini') {
  localStorage.setItem(keyName(p), value.trim())
  window.dispatchEvent(new Event('kbju-key-changed'))
}

export function removeApiKey(p: ProviderId = 'gemini') {
  localStorage.removeItem(keyName(p))
  if (p === 'gemini') localStorage.removeItem(LEGACY_GEMINI)
  window.dispatchEvent(new Event('kbju-key-changed'))
}

/** Для показа: только последние 4 символа. */
export function maskKey(k: string): string {
  if (!k) return ''
  return '••••••••' + k.slice(-4)
}
