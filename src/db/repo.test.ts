import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { addEntry, copyMeal, createFood, deleteEntry, deleteFood, entriesForDate, updateEntry } from './repo'

const per100 = { kcal: 343, protein: 12.6, fat: 3.3, carbs: 62.1 }

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('дневник', () => {
  it('добавить, изменить, удалить', async () => {
    const id = await addEntry({ date: '2026-12-05', meal: 'lunch', name: 'Гречка', grams: 150, per100 })
    await updateEntry(id, { grams: 200, meal: 'dinner' })
    let list = await entriesForDate('2026-12-05')
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ grams: 200, meal: 'dinner' })
    await deleteEntry(id)
    list = await entriesForDate('2026-12-05')
    expect(list).toHaveLength(0)
  })

  it('отмечает продукт как недавний', async () => {
    const foodId = await createFood({ name: 'Гречка', ...per100 })
    await addEntry({ date: '2026-12-05', meal: 'lunch', name: 'Гречка', grams: 100, per100, foodId })
    expect((await db.foods.get(foodId))?.lastUsedAt).toBeGreaterThan(0)
  })

  it('«как вчера» копирует только нужный приём пищи', async () => {
    await addEntry({ date: '2026-12-04', meal: 'breakfast', name: 'Овсянка', grams: 60, per100 })
    await addEntry({ date: '2026-12-04', meal: 'breakfast', name: 'Банан', grams: 120, per100 })
    await addEntry({ date: '2026-12-04', meal: 'lunch', name: 'Суп', grams: 300, per100 })
    const n = await copyMeal('2026-12-04', '2026-12-05', 'breakfast')
    expect(n).toBe(2)
    const today = await entriesForDate('2026-12-05')
    expect(today.map((e) => e.name)).toEqual(['Овсянка', 'Банан'])
    expect(today.every((e) => e.meal === 'breakfast')).toBe(true)
    // вчерашние записи на месте
    expect(await entriesForDate('2026-12-04')).toHaveLength(3)
  })

  it('удаление продукта не трогает дневник', async () => {
    const foodId = await createFood({ name: 'Гречка', ...per100 })
    await addEntry({ date: '2026-12-05', meal: 'lunch', name: 'Гречка', grams: 100, per100, foodId })
    await deleteFood(foodId)
    const list = await entriesForDate('2026-12-05')
    expect(list[0].per100).toEqual(per100)
  })
})

describe('вес', () => {
  it('одна запись на день, свежий вес попадает в профиль', async () => {
    const { setWeight } = await import('./repo')
    await db.settings.put({
      key: 'profile',
      value: { sex: 'male', age: 30, heightCm: 180, weightKg: 80, activity: 'moderate', goal: 'lose', manual: null, updatedAt: 0 },
    })
    await setWeight('2026-12-01', 79.5)
    await setWeight('2026-12-01', 79.2)
    expect(await db.weights.count()).toBe(1)
    expect(((await db.settings.get('profile'))?.value as { weightKg: number }).weightKg).toBe(79.2)
    // запись задним числом не меняет профиль
    await setWeight('2026-11-20', 81)
    expect(((await db.settings.get('profile'))?.value as { weightKg: number }).weightKg).toBe(79.2)
  })
})

describe('исправления', () => {
  it('«как вчера» дважды подряд не дублирует', async () => {
    await addEntry({ date: '2026-12-04', meal: 'breakfast', name: 'Овсянка', grams: 60, per100 })
    const [a, b] = await Promise.all([copyMeal('2026-12-04', '2026-12-05', 'breakfast'), copyMeal('2026-12-04', '2026-12-05', 'breakfast')])
    expect(a + b).toBe(1)
    expect(await entriesForDate('2026-12-05')).toHaveLength(1)
  })
  it('удаление последнего веса возвращает в профиль предыдущий', async () => {
    const { setWeight, deleteWeight } = await import('./repo')
    await db.settings.put({
      key: 'profile',
      value: { sex: 'male', age: 30, heightCm: 180, weightKg: 80, activity: 'moderate', goal: 'lose', manual: null, updatedAt: 0 },
    })
    await setWeight('2026-12-01', 80)
    await setWeight('2026-12-02', 7.95) // опечатка
    const wrong = await db.weights.where('date').equals('2026-12-02').first()
    await deleteWeight(wrong!.id)
    expect(((await db.settings.get('profile'))?.value as { weightKg: number }).weightKg).toBe(80)
  })
})

describe('приём пищи по времени', () => {
  it('утро, день, вечер, ночь', async () => {
    const { mealByTime } = await import('./repo')
    const at = (h: number) => mealByTime(new Date(2026, 11, 5, h, 30))
    expect([at(8), at(13), at(19), at(23), at(2)]).toEqual(['breakfast', 'lunch', 'dinner', 'snack', 'snack'])
  })
})
