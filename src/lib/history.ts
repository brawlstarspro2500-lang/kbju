import type { Entry, MealType } from '../db/db'
import { normalize } from './food'

export interface HistoryFilter {
  query: string
  meals: MealType[]
  /** Только распознанное ИИ (примерные значения). */
  aiOnly: boolean
}

/** Фильтр истории: поиск по названию и ингредиентам, приёмы пищи, только ИИ. */
export function filterEntries(entries: Entry[], f: HistoryFilter): Entry[] {
  const words = normalize(f.query).split(' ').filter(Boolean)
  return entries.filter((e) => {
    if (f.meals.length && !f.meals.includes(e.meal)) return false
    if (f.aiOnly && !e.approx) return false
    if (!words.length) return true
    const hay = normalize([e.name, ...(e.ingredients ?? []).map((i) => i.name)].join(' '))
    return words.every((w) => hay.includes(w))
  })
}

/** Группировка по дням, новые сверху. */
export function groupByDate(entries: Entry[]): { date: string; items: Entry[] }[] {
  const map = new Map<string, Entry[]>()
  for (const e of [...entries].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))) {
    const list = map.get(e.date) ?? []
    list.push(e)
    map.set(e.date, list)
  }
  return [...map.entries()].map(([date, items]) => ({ date, items }))
}

export interface Frequent {
  name: string
  count: number
  avgGrams: number
  last: Entry
}

/** Часто употребляемое: по названию (без учёта регистра и «ё»), самые частые сверху. */
export function frequentFoods(entries: Entry[], limit = 15): Frequent[] {
  const map = new Map<string, { count: number; grams: number; last: Entry }>()
  for (const e of entries) {
    const k = normalize(e.name)
    const cur = map.get(k)
    if (!cur) map.set(k, { count: 1, grams: e.grams, last: e })
    else {
      cur.count++
      cur.grams += e.grams
      if (e.createdAt > cur.last.createdAt) cur.last = e
    }
  }
  return [...map.values()]
    .map((v) => ({ name: v.last.name, count: v.count, avgGrams: Math.round(v.grams / v.count), last: v.last }))
    .sort((a, b) => b.count - a.count || b.last.createdAt - a.last.createdAt)
    .slice(0, limit)
}
