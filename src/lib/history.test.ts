import { describe, expect, it } from 'vitest'
import { filterEntries, frequentFoods, groupByDate } from './history'
import type { Entry } from '../db/db'

let n = 0
const e = (name: string, over: Partial<Entry> = {}): Entry => ({
  id: String(++n),
  date: '2026-12-05',
  meal: 'lunch',
  name,
  grams: 100,
  per100: { kcal: 100, protein: 1, fat: 1, carbs: 1 },
  createdAt: n,
  ...over,
})

describe('история', () => {
  const list = [
    e('Гречка'),
    e('Плов', { ingredients: [{ name: 'Рис', grams: 150 }, { name: 'Курица', grams: 100 }], approx: true }),
    e('Мёд', { meal: 'breakfast', date: '2026-12-04' }),
  ]
  it('поиск по названию, «ё» = «е»', () => expect(filterEntries(list, { query: 'мед', meals: [], aiOnly: false }).map((x) => x.name)).toEqual(['Мёд']))
  it('поиск по ингредиентам', () => expect(filterEntries(list, { query: 'курица', meals: [], aiOnly: false }).map((x) => x.name)).toEqual(['Плов']))
  it('фильтр по приёму пищи и только ИИ', () => {
    expect(filterEntries(list, { query: '', meals: ['breakfast'], aiOnly: false })).toHaveLength(1)
    expect(filterEntries(list, { query: '', meals: [], aiOnly: true }).map((x) => x.name)).toEqual(['Плов'])
  })
  it('группировка по дням: новые сверху', () => {
    expect(groupByDate(list).map((g) => g.date)).toEqual(['2026-12-05', '2026-12-04'])
  })
  it('частые продукты', () => {
    const f = frequentFoods([e('Кофе', { grams: 200 }), e('кофе', { grams: 300 }), e('Яблоко'), e('КОФЕ', { grams: 250 })])
    expect(f[0]).toMatchObject({ count: 3, avgGrams: 250, name: 'КОФЕ' })
    expect(f[1].name).toBe('Яблоко')
  })
})
