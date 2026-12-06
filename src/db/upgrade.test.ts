import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { KbjuDB } from './db'
import { addWater, mergeFeatures, sumWater, undoLastWater } from './repo'
import { parseBackup } from './backup'

describe('обновление базы не стирает данные', () => {
  it('база версии 1 с записями открывается новой версией: всё на месте, появилась вода', async () => {
    const name = 'kbju-upgrade-test'
    const old = new Dexie(name)
    old.version(1).stores({
      settings: 'key',
      foods: 'id, name, barcode, favorite, lastUsedAt',
      dishes: 'id, name, favorite, lastUsedAt',
      entries: 'id, date, [date+meal], foodId, dishId',
      weights: 'id, date',
    })
    await old.table('entries').add({ id: 'e1', date: '2026-12-01', meal: 'lunch', name: 'Суп', grams: 300, per100: { kcal: 50, protein: 3, fat: 2, carbs: 5 }, createdAt: 1 })
    await old.table('settings').put({ key: 'profile', value: { weightKg: 70 } })
    await old.table('weights').add({ id: 'w1', date: '2026-12-01', weightKg: 70 })
    old.close()

    const fresh = new KbjuDB(name)
    await fresh.open()
    expect(fresh.verno).toBe(3)
    expect(await fresh.entries.get('e1')).toMatchObject({ name: 'Суп', grams: 300 })
    expect(await fresh.settings.get('profile')).toBeTruthy()
    expect(await fresh.weights.count()).toBe(1)
    expect(await fresh.water.count()).toBe(0)
    expect(await fresh.aicache.count()).toBe(0)
    fresh.close()
  })

  it('база версии 2 с водой открывается версией 3 без потерь', async () => {
    const name = 'kbju-upgrade-v2'
    const old = new Dexie(name)
    old.version(1).stores({ settings: 'key', foods: 'id, name, barcode, favorite, lastUsedAt', dishes: 'id, name, favorite, lastUsedAt', entries: 'id, date, [date+meal], foodId, dishId', weights: 'id, date' })
    old.version(2).stores({ water: 'id, date' })
    await old.table('water').add({ id: 'w1', date: '2026-12-05', ml: 250, createdAt: 1 })
    await old.table('entries').add({ id: 'e1', date: '2026-12-05', meal: 'snack', name: 'Яблоко', grams: 150, per100: { kcal: 52, protein: 0.3, fat: 0.2, carbs: 14 }, createdAt: 1 })
    old.close()
    const fresh = new KbjuDB(name)
    await fresh.open()
    expect(fresh.verno).toBe(3)
    expect(await fresh.water.get('w1')).toMatchObject({ ml: 250 })
    expect(await fresh.entries.get('e1')).toMatchObject({ name: 'Яблоко' })
    fresh.close()
  })
})

describe('вода и настройки', () => {
  it('по умолчанию всё выключено', () => {
    expect(mergeFeatures(undefined)).toEqual({ water: false, waterGoalMl: 2000, reminders: { meals: false, water: false } })
    expect(mergeFeatures({ water: 'да', waterGoalMl: 99999, reminders: null })).toEqual({ water: false, waterGoalMl: 2000, reminders: { meals: false, water: false } })
    expect(mergeFeatures({ water: true, waterGoalMl: 2500, reminders: { meals: true } })).toEqual({ water: true, waterGoalMl: 2500, reminders: { meals: true, water: false } })
  })
  it('сумма и отмена последнего стакана', async () => {
    await addWater('2026-12-05', 250)
    await addWater('2026-12-05', 500)
    await addWater('2026-12-04', 300)
    const { db } = await import('./db')
    expect(sumWater(await db.water.where('date').equals('2026-12-05').toArray())).toBe(750)
    const undone = await undoLastWater('2026-12-05')
    expect(undone?.ml).toBe(500)
    expect(sumWater(await db.water.where('date').equals('2026-12-05').toArray())).toBe(250)
  })
  it('старая копия без воды загружается', () => {
    const r = parseBackup(JSON.stringify({ app: 'kbju', format: 1, data: { entries: [], settings: [] } }))
    expect(r.data.water).toEqual([])
  })
})
