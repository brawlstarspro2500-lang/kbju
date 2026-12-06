import type { Per100 } from './food'
import { macrosFor } from './food'

/** Сложить ингредиенты в одно блюдо: общий вес и КБЖУ на 100 г. */
export function combineItems(items: { grams: number; per100: Per100 }[]): { grams: number; per100: Per100 } {
  const grams = items.reduce((s, i) => s + i.grams, 0)
  if (grams <= 0) return { grams: 0, per100: { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 } }
  const t = items.reduce(
    (acc, i) => {
      const m = macrosFor(i.per100, i.grams)
      return { kcal: acc.kcal + m.kcal, protein: acc.protein + m.protein, fat: acc.fat + m.fat, carbs: acc.carbs + m.carbs, fiber: acc.fiber + (m.fiber ?? 0) }
    },
    { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 },
  )
  const k = 100 / grams
  const r = (n: number) => Math.round(n * 10) / 10
  return { grams: Math.round(grams), per100: { kcal: Math.round(t.kcal * k), protein: r(t.protein * k), fat: r(t.fat * k), carbs: r(t.carbs * k), fiber: r(t.fiber * k) } }
}
