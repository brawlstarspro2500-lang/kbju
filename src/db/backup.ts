// Резервная копия: все данные дневника в один JSON-файл.
// API-ключ ИИ хранится отдельно (localStorage) и в копию НЕ попадает.
import { tr } from '../i18n'
import { validateBody, type BodyParams } from '../lib/nutrition'
import { mergeFeatures } from './repo'
import { mergePrefs } from '../settings/prefs'
import { db, type WaterRecord, type Dish, type Entry, type Food, type SettingRow, type WeightRecord } from './db'

export const BACKUP_APP = 'kbju'
export const BACKUP_FORMAT = 1

/** Настройки, которые переносятся в копию. Всё остальное (служебное) — нет. */
const SETTINGS_IN_BACKUP = ['profile', 'theme', 'aiModel', 'features', 'prefs']

export interface BackupData {
  settings: SettingRow[]
  foods: Food[]
  dishes: Dish[]
  entries: Entry[]
  weights: WeightRecord[]
  water: WaterRecord[]
}

export interface BackupFile {
  app: typeof BACKUP_APP
  format: number
  exportedAt: string
  counts: Record<keyof BackupData, number>
  data: BackupData
}

export class BackupError extends Error {}

// ---------- Проверка записей ----------
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const isPer100 = (p: unknown): boolean => {
  if (!p || typeof p !== 'object') return false
  const o = p as Record<string, unknown>
  return ['kcal', 'protein', 'fat', 'carbs'].every((k) => isNum(o[k]) && (o[k] as number) >= 0)
}
const MEALS = ['breakfast', 'lunch', 'dinner', 'snack']

const validators: { [K in keyof BackupData]: (r: unknown) => boolean } = {
  settings: (r) => {
    const o = r as SettingRow
    if (!o || !SETTINGS_IN_BACKUP.includes(o.key)) return false
    if (o.key === 'theme') return ['auto', 'light', 'dark', 'amoled'].includes(o.value as string)
    if (o.key === 'aiModel') return isStr(o.value) && (o.value as string).length < 100
    if (o.key === 'features' || o.key === 'prefs') return !!o.value && typeof o.value === 'object'
    // profile: параметры тела в разумных пределах, ручная норма — числа ≥ 0 или null
    const p = o.value as Partial<BodyParams> & { manual?: unknown }
    if (!p || typeof p !== 'object' || ![p.age, p.heightCm, p.weightKg].every(isNum) || validateBody(p) !== null) return false
    if (!['male', 'female'].includes(p.sex as string)) return false
    if (!['minimal', 'light', 'moderate', 'high', 'extreme'].includes(p.activity as string)) return false
    if (!['lose', 'maintain', 'gain'].includes(p.goal as string)) return false
    return p.manual === null || p.manual === undefined || isPer100(p.manual)
  },
  foods: (r) => {
    const o = r as Food
    return !!o && isStr(o.id) && isStr(o.name) && isPer100(o)
  },
  dishes: (r) => {
    const o = r as Dish
    return (
      !!o &&
      isStr(o.id) &&
      isStr(o.name) &&
      Array.isArray(o.ingredients) &&
      o.ingredients.every((i) => i && isStr(i.name) && isNum(i.grams) && i.grams > 0 && isPer100(i.per100))
    )
  },
  entries: (r) => {
    const o = r as Entry
    if (o && o.photo !== undefined && !(typeof o.photo === 'string' && o.photo.startsWith('data:image/') && o.photo.length < 400_000)) return false
    return !!o && isStr(o.id) && isDate(o.date) && MEALS.includes(o.meal) && isStr(o.name) && isNum(o.grams) && o.grams > 0 && isPer100(o.per100)
  },
  weights: (r) => {
    const o = r as WeightRecord
    return !!o && isStr(o.id) && isDate(o.date) && isNum(o.weightKg) && o.weightKg > 0
  },
  water: (r) => {
    const o = r as WaterRecord
    return !!o && isStr(o.id) && isDate(o.date) && isNum(o.ml) && o.ml > 0 && o.ml <= 5000
  },
}

const TABLES = Object.keys(validators) as (keyof BackupData)[]

/** Собрать файл копии из данных (чистая функция — легко тестировать). */
export function buildBackup(data: BackupData, now = new Date()): BackupFile {
  const clean: BackupData = { ...data, settings: data.settings.filter((s) => SETTINGS_IN_BACKUP.includes(s.key)) }
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    exportedAt: now.toISOString(),
    counts: Object.fromEntries(TABLES.map((t) => [t, clean[t].length])) as BackupFile['counts'],
    data: clean,
  }
}

/** Разобрать и проверить файл копии. Неверные записи пропускаются и считаются. */
export function parseBackup(text: string): { data: BackupData; skipped: number; exportedAt?: string } {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new BackupError(tr("Это не файл резервной копии: не удалось прочитать JSON."))
  }
  const f = json as Partial<BackupFile>
  if (!f || typeof f !== 'object' || f.app !== BACKUP_APP || !f.data || typeof f.data !== 'object')
    throw new BackupError(tr("Это не резервная копия этого приложения."))
  if (typeof f.format !== 'number' || f.format > BACKUP_FORMAT)
    throw new BackupError(tr("Копия сделана более новой версией приложения. Обновите приложение и попробуйте снова."))
  let skipped = 0
  const data = {} as BackupData
  for (const t of TABLES) {
    const raw = (f.data as unknown as Record<string, unknown>)[t]
    const arr = Array.isArray(raw) ? raw : []
    const ok = arr.filter(validators[t])
    skipped += arr.length - ok.length
    ;(data as unknown as Record<string, unknown[]>)[t] = ok
  }
  data.settings = data.settings.map((st) => (st.key === 'features' ? { ...st, value: mergeFeatures(st.value) } : st.key === 'prefs' ? { ...st, value: mergePrefs(st.value) } : st))
  return { data, skipped, exportedAt: typeof f.exportedAt === 'string' ? f.exportedAt : undefined }
}

// ---------- Работа с базой ----------

export async function exportAll(now = new Date(), opts: { includePhotos?: boolean } = {}): Promise<BackupFile> {
  const [settings, foods, dishes, entries, weights, water] = await Promise.all([
    db.settings.toArray(),
    db.foods.toArray(),
    db.dishes.toArray(),
    db.entries.toArray(),
    db.weights.toArray(),
    db.water.toArray(),
  ])
  // Фото — только если пользователь включил это в Настройках (иначе файл копии станет огромным).
  const ents = opts.includePhotos ? entries : entries.map(({ photo: _p, ...e }) => e)
  return buildBackup({ settings, foods, dishes, entries: ents, weights, water }, now)
}

/**
 * Загрузить копию.
 * merge — добавить к текущим данным (записи с тем же id заменяются версией из копии);
 * replace — сначала стереть всё текущее (кроме ключа ИИ, он не в базе).
 */
export async function importAll(data: BackupData, mode: 'merge' | 'replace') {
  await db.transaction('rw', [db.settings, db.foods, db.dishes, db.entries, db.weights, db.water], async () => {
    if (mode === 'replace') {
      await Promise.all([db.foods.clear(), db.dishes.clear(), db.entries.clear(), db.weights.clear(), db.water.clear()])
      await db.settings.bulkDelete(SETTINGS_IN_BACKUP)
    }
    await db.settings.bulkPut(data.settings)
    await db.foods.bulkPut(data.foods)
    await db.dishes.bulkPut(data.dishes)
    await db.entries.bulkPut(data.entries)
    await db.weights.bulkPut(data.weights)
    await db.water.bulkPut(data.water)
  })
}

export function backupFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `kbju-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`
}
