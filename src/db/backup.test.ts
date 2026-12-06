import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { addEntry, createDish, createFood, setWeight } from './repo'
import { backupFileName, buildBackup, exportAll, importAll, parseBackup } from './backup'

const per100 = { kcal: 343, protein: 12.6, fat: 3.3, carbs: 62.1 }
const profile = { sex: 'male', age: 30, heightCm: 180, weightKg: 80, activity: 'moderate', goal: 'maintain', manual: null, updatedAt: 1 }

async function seed() {
  await db.settings.put({ key: 'profile', value: profile })
  await db.settings.put({ key: 'theme', value: 'dark' })
  await db.settings.put({ key: 'lastBackupAt', value: 123 })
  const foodId = await createFood({ name: 'Гречка', ...per100 })
  await createDish({ name: 'Каша', ingredients: [{ foodId, name: 'Гречка', grams: 100, per100 }], cookedWeight: 300 })
  await addEntry({ date: '2026-12-05', meal: 'lunch', name: 'Гречка', grams: 150, per100, foodId })
  await addEntry({ date: '2026-12-05', meal: 'dinner', name: 'Котлета', grams: 120, per100, approx: true })
  await setWeight('2026-12-05', 79.5)
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
})

// localStorage для тестов в node
const store = new Map<string, string>()
globalThis.localStorage ??= {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage

describe('резервная копия', () => {
  it('экспорт → импорт в пустую базу возвращает всё как было', async () => {
    await seed()
    const before = await exportAll(new Date('2026-12-05T10:00:00Z'))
    const text = JSON.stringify(before)
    await Promise.all(db.tables.map((t) => t.clear()))
    const { data, skipped } = parseBackup(text)
    expect(skipped).toBe(0)
    await importAll(data, 'replace')
    const after = await exportAll(new Date('2026-12-05T10:00:00Z'))
    expect(after).toEqual(before)
    expect(after.counts).toEqual({ settings: 2, foods: 1, dishes: 1, entries: 2, weights: 1, water: 0 })
  })

  it('ключ ИИ в копию не попадает', async () => {
    await seed()
    localStorage.setItem('kbju.geminiKey', 'SECRET-KEY-123')
    const text = JSON.stringify(await exportAll())
    expect(text).not.toContain('SECRET-KEY-123')
    expect(text).not.toContain('geminiKey')
  })

  it('служебные настройки не переносятся', async () => {
    await seed()
    const b = await exportAll()
    expect(b.data.settings.map((s) => s.key).sort()).toEqual(['profile', 'theme'])
  })

  it('замена стирает текущие данные', async () => {
    await seed()
    const backup = JSON.stringify(await exportAll())
    await addEntry({ date: '2026-12-06', meal: 'snack', name: 'Яблоко', grams: 150, per100 })
    await importAll(parseBackup(backup).data, 'replace')
    expect(await db.entries.where('date').equals('2026-12-06').count()).toBe(0)
  })

  it('объединение сохраняет новые записи и не дублирует старые', async () => {
    await seed()
    const backup = JSON.stringify(await exportAll())
    await addEntry({ date: '2026-12-06', meal: 'snack', name: 'Яблоко', grams: 150, per100 })
    await importAll(parseBackup(backup).data, 'merge')
    await importAll(parseBackup(backup).data, 'merge')
    expect(await db.entries.count()).toBe(3)
  })

  it('битые записи пропускаются и считаются', () => {
    const f = buildBackup({ settings: [], foods: [], dishes: [], entries: [], weights: [], water: [] })
    const bad = {
      ...f,
      data: {
        ...f.data,
        entries: [
          { id: 'a', date: '2026-12-05', meal: 'lunch', name: 'Ок', grams: 100, per100, createdAt: 1 },
          { id: 'b', date: '5 декабря', meal: 'lunch', name: 'Плохая дата', grams: 100, per100 },
          { id: 'c', date: '2026-12-05', meal: 'brunch', name: 'Плохой приём', grams: 100, per100 },
          { id: 'd', date: '2026-12-05', meal: 'lunch', name: 'Минус', grams: -1, per100 },
          null,
        ],
        settings: [{ key: 'geminiKey', value: 'x' }],
      },
    }
    const r = parseBackup(JSON.stringify(bad))
    expect(r.data.entries.map((e) => e.id)).toEqual(['a'])
    expect(r.data.settings).toEqual([])
    expect(r.skipped).toBe(5)
  })

  it('чужой файл и мусор', () => {
    expect(() => parseBackup('не json')).toThrow(/JSON/)
    expect(() => parseBackup('{"hello":1}')).toThrow(/не резервная копия/)
    expect(() => parseBackup(JSON.stringify({ app: 'kbju', format: 99, data: {} }))).toThrow(/более новой/)
  })

  it('фото по умолчанию не попадает в копию, по желанию — попадает', async () => {
    await addEntry({ date: '2026-12-05', meal: 'lunch', name: 'С фото', grams: 100, per100, photo: 'data:image/jpeg;base64,AAAA' })
    expect(JSON.stringify(await exportAll())).not.toContain('data:image')
    const withPhotos = JSON.stringify(await exportAll(new Date(), { includePhotos: true }))
    expect(withPhotos).toContain('data:image/jpeg')
    expect(parseBackup(withPhotos).data.entries[0].photo).toBe('data:image/jpeg;base64,AAAA')
  })
  it('чужое «фото» (не картинка) отбрасывается при загрузке', () => {
    const f = buildBackup({ settings: [], foods: [], dishes: [], entries: [], weights: [], water: [] })
    const bad = { ...f, data: { ...f.data, entries: [{ id: 'a', date: '2026-12-05', meal: 'lunch', name: 'x', grams: 1, per100, createdAt: 1, photo: 'javascript:alert(1)' }] } }
    expect(parseBackup(JSON.stringify(bad)).data.entries).toHaveLength(0)
  })
  it('имя файла', () => {
    expect(backupFileName(new Date(2026, 11, 5))).toBe('kbju-backup-2026-12-05.json')
  })
})

describe('проверка профиля в копии', () => {
  const wrap = (settings: unknown[]) => JSON.stringify({ app: 'kbju', format: 1, data: { settings } })
  it('повреждённый профиль и тема пропускаются', () => {
    const r = parseBackup(
      wrap([
        { key: 'profile', value: {} },
        { key: 'profile', value: { ...profile, age: 'тридцать' } },
        { key: 'profile', value: { ...profile, manual: { kcal: 'много' } } },
        { key: 'theme', value: 'purple' },
      ]),
    )
    expect(r.data.settings).toEqual([])
    expect(r.skipped).toBe(4)
  })
  it('нормальный профиль с ручной нормой проходит', () => {
    const p = { ...profile, manual: { kcal: 2000, protein: 120, fat: 70, carbs: 220 } }
    expect(parseBackup(wrap([{ key: 'profile', value: p }, { key: 'theme', value: 'dark' }])).data.settings).toHaveLength(2)
  })
})
