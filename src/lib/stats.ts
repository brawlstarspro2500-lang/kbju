import { addDays } from './date'
import { macrosFor } from './food'
import type { Per100 } from './food'

export interface DayTotal {
  date: string
  kcal: number
  protein: number
  fat: number
  carbs: number
  fiber: number
  /** Есть ли в этот день хоть одна запись. */
  logged: boolean
}

/** Итоги по дням за период [from; to] включительно. Дни без записей тоже есть — с нулями. */
export function dailyTotals(entries: { date: string; grams: number; per100: Per100 }[], from: string, to: string): DayTotal[] {
  const map = new Map<string, DayTotal>()
  for (let d = from; d <= to; d = addDays(d, 1)) {
    map.set(d, { date: d, kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, logged: false })
  }
  for (const e of entries) {
    const day = map.get(e.date)
    if (!day) continue
    const m = macrosFor(e.per100, e.grams)
    day.kcal += m.kcal
    day.protein += m.protein
    day.fat += m.fat
    day.carbs += m.carbs
    day.fiber += m.fiber ?? 0
    day.logged = true
  }
  return [...map.values()]
}

/** Среднее только по дням с записями (пустые дни не тянут среднее вниз). null — записей нет. */
export function averageKcal(days: DayTotal[]): number | null {
  return averageOf(days, 'kcal')
}

export type Metric = 'kcal' | 'protein' | 'fat' | 'carbs' | 'fiber'

/** Среднее показателя по дням с записями. */
export function averageOf(days: DayTotal[], m: Metric): number | null {
  const logged = days.filter((d) => d.logged)
  if (logged.length === 0) return null
  return logged.reduce((s, d) => s + d[m], 0) / logged.length
}
