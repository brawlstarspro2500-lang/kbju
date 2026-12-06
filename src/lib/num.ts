import { locale } from '../i18n'
/** Разбор числа из поля ввода: понимает и запятую, и точку. Пустое или неверное → null. */
export function parseNum(text: string): number | null {
  const t = text.trim().replace(/\s+/g, '').replace(',', '.')
  if (t === '' || !/^-?\d*\.?\d+$|^-?\d+\.$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Округление до заданного числа знаков после запятой. */
export function round(n: number, digits = 0): number {
  const k = 10 ** digits
  return Math.round(n * k) / k
}

/** Число для показа: «1 234», «12,5». */
export function fmt(n: number, digits = 0): string {
  return round(n, digits).toLocaleString(locale(), { maximumFractionDigits: digits })
}
