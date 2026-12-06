import { describe, expect, it } from 'vitest'
import { parseFoodJson } from './parse'
import { demoProvider } from './demo'
import { AiError } from './types'

const item = { name: 'Борщ', grams: 300, kcal100: 50, protein100: 2, fat100: 2.5, carbs100: 5, confidence: 'medium' }

describe('разбор: категория и дополнительные нутриенты', () => {
  it('категория принимается только из списка', () => {
    expect(parseFoodJson({ isFood: true, category: 'lunch', items: [item] }).category).toBe('lunch')
    expect(parseFoodJson({ isFood: true, category: 'brunch', items: [item] }).category).toBeUndefined()
    expect(parseFoodJson({ isFood: true, category: null, items: [item] }).category).toBeUndefined()
  })
  it('сахар, насыщенные жиры и натрий — только правдоподобные', () => {
    const r = parseFoodJson({ isFood: true, items: [{ ...item, sugar100: 3, satFat100: 1, sodium100: 320 }] })
    expect(r.items[0].per100).toMatchObject({ sugar: 3, satFat: 1, sodium: 320 })
  })
  it('насыщенных жиров больше всех жиров, сахара больше углеводов — отбрасываем значение, не позицию', () => {
    const r = parseFoodJson({ isFood: true, items: [{ ...item, sugar100: 9, satFat100: 4, sodium100: -5 }] })
    expect(r.items).toHaveLength(1)
    expect(r.items[0].per100.sugar).toBeUndefined()
    expect(r.items[0].per100.satFat).toBeUndefined()
    expect(r.items[0].per100.sodium).toBeUndefined()
  })
  it('null вместо необязательных значений (строгий режим OpenAI) не ломает разбор', () => {
    const r = parseFoodJson({ isFood: true, items: [{ ...item, sugar100: null, satFat100: null, sodium100: null, fiber100: null }] })
    expect(r.items[0].per100).toEqual({ kcal: 50, protein: 2, fat: 2.5, carbs: 5 })
  })
})

describe('состояния анализа', () => {
  it('«нет еды» — понятная ошибка, а не пустой результат', () => {
    try {
      parseFoodJson({ isFood: false, items: [] })
      throw new Error('не сработало')
    } catch (e) {
      expect((e as AiError).kind).toBe('no_food')
    }
  })
  it('мусорный ответ — ошибка bad_response', () => {
    try {
      parseFoodJson('привет')
      throw new Error('не сработало')
    } catch (e) {
      expect((e as AiError).kind).toBe('bad_response')
    }
  })
  it('демо-результат помечен и содержит блюдо с ингредиентами', async () => {
    const r = await demoProvider.recognize({ base64: '', mimeType: 'image/jpeg' }, '', { apiKey: '', model: 'demo' })
    expect(r.demo).toBe(true)
    expect(r.items.length).toBeGreaterThan(1)
    expect(r.dishName).toBeTruthy()
  })
})
