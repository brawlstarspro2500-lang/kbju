import Dexie, { type Table } from 'dexie'
import type { Macros, BodyParams } from '../lib/nutrition'

// ВАЖНО для сохранности данных при обновлениях:
// - схему меняем только добавлением новой версии db.version(N+1);
// - таблицы и поля никогда не удаляем и не переименовываем;
// - API-ключ ИИ в этой базе НЕ хранится (он отдельно, в localStorage — см. src/lib/secret.ts),
//   поэтому в резервную копию он попасть не может.

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack'

import type { Per100 } from '../lib/food'
export type { Per100 }

export interface Food extends Per100 {
  id: string
  name: string
  brand?: string
  barcode?: string
  favorite?: 0 | 1
  lastUsedAt?: number
  source?: 'user' | 'off' | 'ai'
  createdAt: number
}

export interface DishIngredient {
  foodId: string
  name: string
  grams: number
  per100: Per100
}

export interface Dish {
  id: string
  name: string
  ingredients: DishIngredient[]
  /** Вес готового блюда, г (после варки/жарки). Если не задан — сумма ингредиентов. */
  cookedWeight?: number
  favorite?: 0 | 1
  lastUsedAt?: number
  createdAt: number
}

export interface Entry {
  id: string
  date: string // ГГГГ-ММ-ДД, локальная дата
  meal: MealType
  name: string
  grams: number
  per100: Per100
  foodId?: string
  dishId?: string
  /** Значения примерные (распознаны ИИ). */
  approx?: boolean
  /** Блюдо из нескольких ингредиентов (как распознал ИИ). */
  ingredients?: { name: string; grams: number }[]
  /** Миниатюра фото (data:image/jpeg), если включено сохранение миниатюр. */
  photo?: string
  /** Запись сделана в демо-режиме (не настоящий ИИ). */
  demo?: boolean
  createdAt: number
}

export interface WeightRecord {
  id: string
  date: string
  weightKg: number
}

export interface Profile extends BodyParams {
  /** Ручная норма. Если null — используется расчётная. */
  manual: Macros | null
  updatedAt: number
}

export type Theme = 'auto' | 'light' | 'dark' | 'amoled'

export interface WaterRecord {
  id: string
  date: string
  ml: number
  createdAt: number
}

/** Дополнительные функции. Всё выключено по умолчанию. */
export interface Features {
  water: boolean
  /** Цель по воде, мл в день. */
  waterGoalMl: number
  reminders: {
    /** Напоминать записать еду, если приём пищи пустой. */
    meals: boolean
    /** Напоминать выпить воды, если отстаёте от цели (только при включённой воде). */
    water: boolean
  }
}

export const DEFAULT_FEATURES: Features = { water: false, waterGoalMl: 2000, reminders: { meals: false, water: false } }

export interface DayScore {
  /** Хэш записей дня — если записи поменялись, оценку нужно обновить. */
  hash: string
  score: number
  summary: string
  tips: string[]
  at: number
}

export interface SettingsMap {
  profile: Profile
  theme: Theme
  lastBackupAt: number
  /** Название модели ИИ (не секрет). */
  aiModel: string
  /** До какого времени не напоминать о резервной копии. */
  backupSnoozeUntil: number
  features: Features
  /** Закрытые напоминания: id → дата (ГГГГ-ММ-ДД), до конца которой не показывать. */
  remindersDismissed: Record<string, string>
  /** Оценки дней от ИИ: дата → оценка. */
  dayScores: Record<string, DayScore>
  /** Настройки отображения и ИИ (см. src/settings/prefs.ts). */
  prefs: unknown
  /** Модели ИИ по провайдерам (не секрет). */
  aiModels: Record<string, string>
}

export interface SettingRow {
  key: string
  value: unknown
}

export class KbjuDB extends Dexie {
  settings!: Table<SettingRow, string>
  foods!: Table<Food, string>
  dishes!: Table<Dish, string>
  entries!: Table<Entry, string>
  weights!: Table<WeightRecord, string>
  water!: Table<WaterRecord, string>
  aicache!: Table<{ key: string; at: number; value: unknown }, string>

  constructor(name = 'kbju') {
    super(name)
    this.version(1).stores({
      settings: 'key',
      foods: 'id, name, barcode, favorite, lastUsedAt',
      dishes: 'id, name, favorite, lastUsedAt',
      entries: 'id, date, [date+meal], foodId, dishId',
      weights: 'id, date',
    })
    // Версия 2: учёт воды. Только добавляем — старые таблицы и данные не трогаем.
    this.version(2).stores({
      water: 'id, date',
    })
    // Версия 3: кэш ответов ИИ (повторный запрос того же фото/текста не тратит лимит). Только добавляем.
    this.version(3).stores({
      aicache: 'key, at',
    })
  }
}

export const db = new KbjuDB()

export function newId(): string {
  return crypto.randomUUID()
}

export async function getSetting<K extends keyof SettingsMap>(key: K): Promise<SettingsMap[K] | undefined> {
  const row = await db.settings.get(key)
  return row?.value as SettingsMap[K] | undefined
}

export async function setSetting<K extends keyof SettingsMap>(key: K, value: SettingsMap[K]): Promise<void> {
  await db.settings.put({ key, value })
}

/** Просим браузер не удалять данные при нехватке места. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true
      return await navigator.storage.persist()
    }
  } catch {
    /* не поддерживается — не страшно */
  }
  return false
}

let lastStamp = 0
/** Время создания, строго растущее — чтобы порядок записей не путался, даже если они добавлены в одну миллисекунду. */
export function nextStamp(): number {
  lastStamp = Math.max(Date.now(), lastStamp + 1)
  return lastStamp
}
