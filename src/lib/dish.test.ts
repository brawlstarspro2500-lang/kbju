import { describe, expect, it } from 'vitest'
import { dishPer100, dishTotal, rawWeight } from './dish'

const buckwheatDry = { kcal: 343, protein: 12.6, fat: 3.3, carbs: 62.1 }
const oil = { kcal: 899, protein: 0, fat: 99.9, carbs: 0 }
const water = { kcal: 0, protein: 0, fat: 0, carbs: 0 }

describe('блюда', () => {
  const ings = [
    { grams: 200, per100: buckwheatDry },
    { grams: 10, per100: oil },
    { grams: 400, per100: water },
  ]
  it('вес и КБЖУ всего блюда', () => {
    expect(rawWeight(ings)).toBe(610)
    const t = dishTotal(ings)
    expect(t.kcal).toBeCloseTo(686 + 89.9)
    expect(t.fat).toBeCloseTo(6.6 + 9.99)
  })
  it('на 100 г готового: 200 г сухой гречки + 10 г масла → 600 г каши', () => {
    const p = dishPer100(ings, 600)
    expect(p.kcal).toBeCloseTo(775.9 / 6) // ≈ 129,3
    expect(p.protein).toBeCloseTo(25.2 / 6)
  })
  it('уварилось — калорийность на 100 г выше', () => {
    expect(dishPer100(ings, 300).kcal).toBeCloseTo(775.9 / 3)
  })
  it('без веса готового — делим на сумму ингредиентов', () => {
    expect(dishPer100(ings).kcal).toBeCloseTo((775.9 / 610) * 100)
    expect(dishPer100(ings, 0).kcal).toBeCloseTo((775.9 / 610) * 100)
  })
  it('пустое блюдо — нули, без деления на ноль', () => {
    expect(dishPer100([])).toEqual({ kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 })
  })
})
