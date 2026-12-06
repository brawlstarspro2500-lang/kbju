import { describe, expect, it } from 'vitest'
import { combineItems } from './combine'

describe('одно блюдо из ингредиентов', () => {
  it('вес — сумма, КБЖУ сохраняется', () => {
    const r = combineItems([
      { grams: 200, per100: { kcal: 130, protein: 2.7, fat: 0.3, carbs: 28 } }, // рис
      { grams: 100, per100: { kcal: 165, protein: 31, fat: 3.6, carbs: 0 } }, // курица
    ])
    expect(r.grams).toBe(300)
    // всего: 260+165 = 425 ккал на 300 г → 141,7 на 100 г
    expect(r.per100.kcal).toBe(142)
    expect(r.per100.protein).toBeCloseTo((5.4 + 31) / 3, 1)
  })
  it('пусто — нули без деления на ноль', () => {
    expect(combineItems([]).per100.kcal).toBe(0)
  })
})
