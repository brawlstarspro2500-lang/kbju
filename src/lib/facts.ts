// Таблица «Пищевая ценность» для порции: показываем только то, что известно.
import { extrasFor, macrosFor, EXTRA_KEYS, type ExtraKey, type Per100 } from './food'

export interface FactsInput {
  per100: Per100
  grams: number
}

export interface FactRow {
  key: 'fat' | 'satFat' | 'carbs' | 'fiber' | 'sugar' | 'protein' | 'sodium'
  /** Значение для порции: граммы (натрий — миллиграммы). */
  value: number
  unit: 'g' | 'mg'
  /** Вложенная строка (под «Всего жиров» / «Углеводы»). */
  sub?: boolean
}

export const SERVING_MIN = 0.5
export const SERVING_MAX = 10
export const SERVING_STEP = 0.5

/** Шаг счётчика порций: ±0.5 в пределах от 0.5 до 10. */
export function stepServings(current: number, dir: 1 | -1): number {
  const next = Math.round((current + dir * SERVING_STEP) * 100) / 100
  return Math.min(SERVING_MAX, Math.max(SERVING_MIN, next))
}

/**
 * Строки таблицы для набора продуктов. Белки, жиры и углеводы известны всегда.
 * Клетчатка, сахар, насыщенные жиры и натрий — только если значение есть у ВСЕХ продуктов
 * (если хоть у одного его нет, сумма была бы занижена и вводила бы в заблуждение).
 */
export function nutritionFacts(items: FactsInput[]): FactRow[] {
  if (items.length === 0) return []
  const m = items.reduce(
    (a, i) => {
      const x = macrosFor(i.per100, i.grams)
      return { protein: a.protein + x.protein, fat: a.fat + x.fat, carbs: a.carbs + x.carbs, fiber: a.fiber + (x.fiber ?? 0) }
    },
    { protein: 0, fat: 0, carbs: 0, fiber: 0 },
  )
  const known = (k: ExtraKey) => items.every((i) => typeof i.per100[k] === 'number')
  const extra = (k: ExtraKey) => items.reduce((s, i) => s + (extrasFor(i.per100, i.grams)[k] ?? 0), 0)
  const rows: FactRow[] = [{ key: 'fat', value: m.fat, unit: 'g' }]
  if (known('satFat')) rows.push({ key: 'satFat', value: extra('satFat'), unit: 'g', sub: true })
  rows.push({ key: 'carbs', value: m.carbs, unit: 'g' })
  if (items.every((i) => typeof i.per100.fiber === 'number')) rows.push({ key: 'fiber', value: m.fiber, unit: 'g', sub: true })
  if (known('sugar')) rows.push({ key: 'sugar', value: extra('sugar'), unit: 'g', sub: true })
  rows.push({ key: 'protein', value: m.protein, unit: 'g' })
  if (known('sodium')) rows.push({ key: 'sodium', value: extra('sodium'), unit: 'mg' })
  return rows
}

export { EXTRA_KEYS }
