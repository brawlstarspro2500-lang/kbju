// Перевод интерфейса. Ключ — русский текст, в en.ts — его английская версия.
// Язык читается при запуске (до создания интерфейса). Смена языка перезапускает приложение,
// поэтому все надписи, включая заранее посчитанные, гарантированно переключаются.
import { EN } from './en'

export type Lang = 'ru' | 'en'

function initial(): Lang {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem('kbju.lang') === 'en' ? 'en' : 'ru'
  } catch {
    return 'ru'
  }
}

let lang: Lang = initial()

export function currentLang(): Lang {
  return lang
}

/** Только для тестов. */
export function _setLangForTests(l: Lang) {
  lang = l
}

/** Сменить язык: запоминаем и перезапускаем приложение. */
export function switchLang(l: Lang) {
  try {
    localStorage.setItem('kbju.lang', l)
  } catch {
    /* ничего */
  }
  if (l !== lang) location.reload()
}

/** Перевод строки. Подстановки: t('Записей: {n}', { n: 5 }). */
export function t(ru: string, vars?: Record<string, string | number>): string {
  let s = lang === 'en' ? (EN[ru] ?? ru) : ru
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
  return s
}

/** Локаль для дат и чисел. */
export function locale(): string {
  return lang === 'en' ? 'en-GB' : 'ru-RU'
}

/** Короткое имя для интерфейса (t часто занято локальными переменными). */
export const tr = t
