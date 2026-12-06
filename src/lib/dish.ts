import { macrosFor, addMacros, ZERO, type Per100 } from './food'
import type { Macros } from './nutrition'

export interface Ingredient {
  grams: number
  per100: Per100
}

/** Суммарный вес сырых ингредиентов, г. */
export function rawWeight(ings: Ingredient[]): number {
  return ings.reduce((s, i) => s + i.grams, 0)
}

/** КБЖУ всего блюда (вся кастрюля/сковорода). */
export function dishTotal(ings: Ingredient[]): Macros {
  return ings.reduce((acc, i) => addMacros(acc, macrosFor(i.per100, i.grams)), ZERO)
}

/**
 * КБЖУ на 100 г ГОТОВОГО блюда.
 * Калории не исчезают при варке — меняется вес (вода выкипает или впитывается).
 * Поэтому делим всё блюдо на вес готового. Если вес готового не задан — на сумму ингредиентов.
 */
export function dishPer100(ings: Ingredient[], cookedWeight?: number): Per100 {
  const weight = cookedWeight && cookedWeight > 0 ? cookedWeight : rawWeight(ings)
  if (weight <= 0) return { ...ZERO }
  const t = dishTotal(ings)
  const k = 100 / weight
  return { kcal: t.kcal * k, protein: t.protein * k, fat: t.fat * k, carbs: t.carbs * k, fiber: (t.fiber ?? 0) * k }
}
