import { tr } from '../i18n'
import type { Macros } from './nutrition'
import { KCAL_PER_GRAM } from './nutrition'

/** Значения на 100 г. */
export interface Per100 {
  kcal: number
  protein: number
  fat: number
  carbs: number
  /** Клетчатка на 100 г — необязательно. */
  fiber?: number
  /** Дополнительно (только если ИИ или источник их дал): насыщенные жиры и сахар, г; натрий, мг. На 100 г. */
  satFat?: number
  sugar?: number
  sodium?: number
}

export type ExtraKey = 'satFat' | 'sugar' | 'sodium'
export const EXTRA_KEYS: ExtraKey[] = ['satFat', 'sugar', 'sodium']

/** Дополнительные нутриенты для порции. Только те, что реально известны (нет ключа — значения нет). */
export function extrasFor(per100: Per100, grams: number): Partial<Record<ExtraKey, number>> {
  const out: Partial<Record<ExtraKey, number>> = {}
  for (const k of EXTRA_KEYS) {
    const v = per100[k]
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = (v * grams) / 100
  }
  return out
}

/** Вес при изменении числа порций (0.5, 1, 1.5…): граммы, округлённые до целых, минимум 1. */
export function scaleGrams(baseGrams: number, servings: number): number {
  return Math.max(1, Math.round(baseGrams * servings))
}

export const ZERO: Macros = { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 }

/** КБЖУ для заданного веса продукта (значения не округляются — округление только при показе). */
export function macrosFor(per100: Per100, grams: number): Macros {
  const k = grams / 100
  return {
    kcal: per100.kcal * k,
    protein: per100.protein * k,
    fat: per100.fat * k,
    carbs: per100.carbs * k,
    fiber: (per100.fiber ?? 0) * k,
  }
}

export function addMacros(a: Macros, b: Macros): Macros {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, fat: a.fat + b.fat, carbs: a.carbs + b.carbs , fiber: (a.fiber ?? 0) + (b.fiber ?? 0) }
}

/** Сумма КБЖУ по записям дневника. */
export function sumEntries(entries: { per100: Per100; grams: number }[]): Macros {
  return entries.reduce((acc, e) => addMacros(acc, macrosFor(e.per100, e.grams)), ZERO)
}

/** Калории, которые получаются из БЖУ (для подсказки «проверьте цифры»). */
export function kcalFromMacros(m: Omit<Per100, 'kcal'>): number {
  return m.protein * KCAL_PER_GRAM.protein + m.fat * KCAL_PER_GRAM.fat + m.carbs * KCAL_PER_GRAM.carbs
}

/** Проверка значений на 100 г. Возвращает текст ошибки или null. */
export function validatePer100(p: Partial<Per100>): string | null {
  for (const [k, label] of [['kcal', tr("Калории")], ['protein', tr("Белки")], ['fat', tr("Жиры")], ['carbs', tr("Углеводы")]] as const) {
    const v = p[k]
    if (v === undefined || v === null || !Number.isFinite(v)) return tr('{l}: введите число', { l: label })
    if (v < 0) return tr('{l} не могут быть меньше нуля', { l: label })
  }
  if (p.fiber !== undefined && p.fiber !== null && (!Number.isFinite(p.fiber) || p.fiber < 0 || p.fiber > 100)) return tr("Клетчатка — от 0 до 100 г на 100 г")
  if (p.kcal! > 900) return tr("Калорий на 100 г не бывает больше 900")
  if (p.protein! + p.fat! + p.carbs! > 100.5) return tr("Белков, жиров и углеводов вместе больше 100 г на 100 г — проверьте цифры")
  return null
}

/** Проверка веса порции. */
export function validateGrams(g: number | null): string | null {
  if (g === null || !Number.isFinite(g)) return tr("Введите вес в граммах")
  if (g <= 0) return tr("Вес должен быть больше нуля")
  if (g > 5000) return tr("Слишком большой вес — до 5000 г")
  return null
}

/** Нормализация текста для поиска: регистр, «ё» → «е», лишние пробелы. */
export function normalize(s: string): string {
  return s.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, ' ').trim()
}

/**
 * Поиск по названию и бренду: должны найтись все слова запроса (в любом порядке, по началу слова или внутри).
 * Сначала — где название начинается с запроса, потом избранное, потом недавние.
 */
export function searchFoods<T extends { name: string; brand?: string; favorite?: 0 | 1; lastUsedAt?: number }>(
  foods: T[],
  query: string,
): T[] {
  const q = normalize(query)
  if (!q) return foods
  const words = q.split(' ')
  const scored: { f: T; score: number }[] = []
  for (const f of foods) {
    const name = normalize(f.name)
    const hay = name + ' ' + normalize(f.brand ?? '')
    if (!words.every((w) => hay.includes(w))) continue
    let score = 0
    if (name.startsWith(q)) score += 100
    else if (name.split(' ').some((w) => w.startsWith(words[0]))) score += 50
    if (f.favorite) score += 20
    if (f.lastUsedAt) score += 10
    scored.push({ f, score })
  }
  return scored
    .sort((a, b) => b.score - a.score || (b.f.lastUsedAt ?? 0) - (a.f.lastUsedAt ?? 0) || a.f.name.localeCompare(b.f.name, 'ru'))
    .map((s) => s.f)
}

/** Копия значений на 100 г (с клетчаткой, если она есть) — для записи в дневник. */
export function per100Of(x: Per100): Per100 {
  return { kcal: x.kcal, protein: x.protein, fat: x.fat, carbs: x.carbs, ...(x.fiber !== undefined && x.fiber !== null ? { fiber: x.fiber } : {}) }
}
