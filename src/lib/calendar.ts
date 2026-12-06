import { addDays, parseDateStr, toDateStr } from './date'

/** Понедельник недели, в которой лежит дата. */
export function weekStart(date: string): string {
  const d = parseDateStr(date)
  const shift = (d.getDay() + 6) % 7 // пн = 0
  return addDays(date, -shift)
}

/** Дни недели (пн–вс), в которой лежит дата. */
export function weekDays(date: string): string[] {
  const start = weekStart(date)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/** Сетка месяца: недели с понедельника, лишние дни соседних месяцев — null. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = new Date(year, month, 1)
  const days = new Date(year, month + 1, 0).getDate()
  const lead = (first.getDay() + 6) % 7
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => toDateStr(new Date(year, month, i + 1)))]
  while (cells.length % 7) cells.push(null)
  const weeks: (string | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}
