import { describe, expect, it } from 'vitest'
import { kcalFromMacros, macrosFor, normalize, searchFoods, sumEntries, validateGrams, validatePer100 } from './food'

const buckwheat = { kcal: 343, protein: 12.6, fat: 3.3, carbs: 62.1 }

describe('пересчёт по граммам', () => {
  it('100 г = значения на 100 г', () => {
    expect(macrosFor(buckwheat, 100)).toEqual({ ...buckwheat, fiber: 0 })
  })
  it('200 г — вдвое больше', () => {
    const m = macrosFor(buckwheat, 200)
    expect(m.kcal).toBeCloseTo(686)
    expect(m.protein).toBeCloseTo(25.2)
    expect(m.fat).toBeCloseTo(6.6)
    expect(m.carbs).toBeCloseTo(124.2)
  })
  it('37 г', () => {
    expect(macrosFor(buckwheat, 37).kcal).toBeCloseTo(126.91)
  })
  it('0 г — нули', () => {
    expect(macrosFor(buckwheat, 0)).toEqual({ kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 })
  })
  it('сумма записей', () => {
    const egg = { kcal: 157, protein: 12.7, fat: 11.5, carbs: 0.7 }
    const s = sumEntries([
      { per100: buckwheat, grams: 150 },
      { per100: egg, grams: 55 },
    ])
    expect(s.kcal).toBeCloseTo(343 * 1.5 + 157 * 0.55)
    expect(s.protein).toBeCloseTo(12.6 * 1.5 + 12.7 * 0.55)
  })
  it('пустой список — нули', () => {
    expect(sumEntries([])).toEqual({ kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 })
  })
  it('клетчатка суммируется, у старых записей без неё — 0', () => {
    const s = sumEntries([
      { per100: { ...buckwheat, fiber: 10 }, grams: 200 },
      { per100: buckwheat, grams: 100 },
    ])
    expect(s.fiber).toBeCloseTo(20)
  })
  it('клетчатка: проверка значения', () => {
    expect(validatePer100({ ...buckwheat, fiber: 11.3 })).toBeNull()
    expect(validatePer100({ ...buckwheat, fiber: -1 })).toMatch(/Клетчатка/)
  })
  it('калории из БЖУ', () => {
    expect(kcalFromMacros({ protein: 10, fat: 10, carbs: 10 })).toBe(170)
  })
})

describe('проверка значений', () => {
  it('нормальный продукт', () => expect(validatePer100(buckwheat)).toBeNull())
  it('отрицательные', () => expect(validatePer100({ ...buckwheat, fat: -1 })).toMatch(/меньше нуля/))
  it('БЖУ больше 100 г', () => expect(validatePer100({ kcal: 500, protein: 50, fat: 40, carbs: 20 })).toMatch(/больше 100/))
  it('калорий слишком много', () => expect(validatePer100({ ...buckwheat, kcal: 1000 })).toMatch(/900/))
  it('пустое поле', () => expect(validatePer100({ ...buckwheat, kcal: undefined })).toMatch(/Калории/))
  it('масло (99,9 г жира) проходит', () => expect(validatePer100({ kcal: 899, protein: 0, fat: 99.9, carbs: 0 })).toBeNull())
  it('граммы', () => {
    expect(validateGrams(150)).toBeNull()
    expect(validateGrams(0)).toMatch(/больше нуля/)
    expect(validateGrams(null)).toMatch(/Введите/)
    expect(validateGrams(9000)).toMatch(/5000/)
  })
})

describe('поиск', () => {
  const foods = [
    { name: 'Гречка отварная' },
    { name: 'Творог 5%', brand: 'Простоквашино' },
    { name: 'Мёд' },
    { name: 'Куриная грудка', favorite: 1 as const },
    { name: 'Грудка индейки', lastUsedAt: 5 },
  ]
  it('ё = е и регистр', () => {
    expect(normalize('  МЁД  ')).toBe('мед')
    expect(searchFoods(foods, 'мед').map((f) => f.name)).toEqual(['Мёд'])
  })
  it('по бренду', () => {
    expect(searchFoods(foods, 'простоквашино').map((f) => f.name)).toEqual(['Творог 5%'])
  })
  it('все слова в любом порядке', () => {
    expect(searchFoods(foods, 'грудка кур').map((f) => f.name)).toEqual(['Куриная грудка'])
  })
  it('сначала то, что начинается с запроса', () => {
    expect(searchFoods(foods, 'грудка').map((f) => f.name)).toEqual(['Грудка индейки', 'Куриная грудка'])
  })
  it('пустой запрос — всё', () => {
    expect(searchFoods(foods, '  ')).toHaveLength(5)
  })
  it('ничего не нашлось', () => {
    expect(searchFoods(foods, 'пицца')).toEqual([])
  })
})
