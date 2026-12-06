import { describe, expect, it } from 'vitest'
import { nutritionFacts, stepServings } from './facts'
import { extrasFor, scaleGrams } from './food'
import { combineItems } from './combine'

const rice = { kcal: 130, protein: 2.7, fat: 0.3, carbs: 28, fiber: 0.4, sugar: 0.1, satFat: 0.1, sodium: 1 }
const chicken = { kcal: 165, protein: 31, fat: 3.6, carbs: 0, fiber: 0 }

describe('порции', () => {
  it('шаг ±0.5 в пределах 0.5–10', () => {
    expect(stepServings(1, 1)).toBe(1.5)
    expect(stepServings(1, -1)).toBe(0.5)
    expect(stepServings(0.5, -1)).toBe(0.5)
    expect(stepServings(10, 1)).toBe(10)
  })
  it('граммы масштабируются по порциям', () => {
    expect(scaleGrams(180, 1.5)).toBe(270)
    expect(scaleGrams(180, 0.5)).toBe(90)
    expect(scaleGrams(1, 0.5)).toBe(1)
  })
})

describe('таблица пищевой ценности', () => {
  it('показывает только известное', () => {
    const keys = nutritionFacts([{ per100: chicken, grams: 100 }]).map((r) => r.key)
    expect(keys).toEqual(['fat', 'carbs', 'fiber', 'protein'])
  })
  it('считает по граммам', () => {
    const rows = nutritionFacts([{ per100: rice, grams: 200 }])
    expect(rows.find((r) => r.key === 'carbs')!.value).toBeCloseTo(56)
    expect(rows.find((r) => r.key === 'sodium')!.value).toBeCloseTo(2)
    expect(rows.find((r) => r.key === 'sodium')!.unit).toBe('mg')
  })
  it('сахар и натрий скрыты, если известны не у всех продуктов', () => {
    const keys = nutritionFacts([{ per100: rice, grams: 100 }, { per100: chicken, grams: 100 }]).map((r) => r.key)
    expect(keys).not.toContain('sugar')
    expect(keys).not.toContain('sodium')
    expect(keys).not.toContain('satFat')
  })
  it('пустой набор — пустая таблица', () => {
    expect(nutritionFacts([])).toEqual([])
  })
})

describe('дополнительные нутриенты', () => {
  it('extrasFor возвращает только известные', () => {
    expect(extrasFor(chicken, 100)).toEqual({})
    expect(extrasFor(rice, 50).sugar).toBeCloseTo(0.05)
  })
  it('блюдо из ингредиентов хранит их только если известны у всех', () => {
    expect(combineItems([{ grams: 100, per100: rice }, { grams: 100, per100: rice }]).per100.sodium).toBe(1)
    expect(combineItems([{ grams: 100, per100: rice }, { grams: 100, per100: chicken }]).per100.sodium).toBeUndefined()
  })
})
