import { locale } from '../i18n'
import { tr } from '../i18n'
/** Локальная дата в формате ГГГГ-ММ-ДД (не UTC — иначе после полуночи по Гринвичу «сегодня» съедет). */
export function toDateStr(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function todayStr(): string {
  return toDateStr(new Date())
}

export function parseDateStr(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s: string, days: number): string {
  const d = parseDateStr(s)
  d.setDate(d.getDate() + days)
  return toDateStr(d)
}

/** Подпись дня: «Сегодня», «Вчера», «Завтра» или «пт, 4 декабря». */
export function dayLabel(date: string, today = todayStr()): string {
  if (date === today) return tr("Сегодня")
  if (date === addDays(today, -1)) return tr("Вчера")
  if (date === addDays(today, 1)) return tr("Завтра")
  const d = parseDateStr(date)
  const opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'long' }
  if (d.getFullYear() !== parseDateStr(today).getFullYear()) opts.year = 'numeric'
  return d.toLocaleDateString(locale(), opts)
}
