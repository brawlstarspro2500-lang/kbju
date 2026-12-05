import { describe, expect, it } from 'vitest'
import { dueReminders, waterPace } from './reminders'
import type { Features, MealType } from '../db/db'

const off: Features = { water: false, waterGoalMl: 2000, reminders: { meals: false, water: false } }
const on: Features = { water: true, waterGoalMl: 2000, reminders: { meals: true, water: true } }
const at = (h: number, m = 0) => new Date(2026, 11, 5, h, m)
const base = { mealsLogged: new Set<MealType>(), waterMl: 0, dismissed: {}, today: '2026-12-05' }

describe('напоминания', () => {
  it('выключены по умолчанию — ничего не показываем', () => {
    expect(dueReminders({ ...base, now: at(23), features: off })).toEqual([])
  })
  it('утром ничего не просим', () => {
    expect(dueReminders({ ...base, now: at(9), features: on })).toEqual([])
  })
  it('днём без завтрака — про завтрак; вечером — только самый свежий пропуск', () => {
    expect(dueReminders({ ...base, now: at(12), features: { ...on, water: false } }).map((r) => r.id)).toEqual(['meal-breakfast'])
    expect(dueReminders({ ...base, now: at(17), features: { ...on, water: false } }).map((r) => r.id)).toEqual(['meal-lunch'])
  })
  it('если записано — не напоминаем', () => {
    const logged = new Set<MealType>(['breakfast', 'lunch'])
    expect(dueReminders({ ...base, mealsLogged: logged, now: at(17), features: { ...on, water: false } })).toEqual([])
  })
  it('вода: отстаёте от графика — напоминаем, догнали — нет', () => {
    expect(waterPace(2000, at(15))).toBe(1000)
    expect(dueReminders({ ...base, mealsLogged: new Set(['breakfast', 'lunch']), now: at(15), features: on }).map((r) => r.id)).toEqual(['water'])
    expect(dueReminders({ ...base, mealsLogged: new Set(['breakfast', 'lunch']), waterMl: 800, now: at(15), features: on })).toEqual([])
  })
  it('напоминание о воде только при включённом учёте воды', () => {
    expect(dueReminders({ ...base, now: at(15), features: { ...on, water: false, reminders: { meals: false, water: true } } })).toEqual([])
  })
  it('закрытое сегодня не возвращается, завтра — снова', () => {
    const dismissed = { 'meal-breakfast': '2026-12-05' }
    expect(dueReminders({ ...base, dismissed, now: at(12), features: { ...on, water: false } })).toEqual([])
    expect(dueReminders({ ...base, dismissed, today: '2026-12-06', now: at(12), features: { ...on, water: false } })).toHaveLength(1)
  })
})
