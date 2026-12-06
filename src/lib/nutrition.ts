import { tr } from '../i18n'
// Расчёт нормы калорий и БЖУ.
// Все правила собраны здесь, чтобы их было легко найти и поменять.

export type Sex = 'male' | 'female'
export type Activity = 'minimal' | 'light' | 'moderate' | 'high' | 'extreme'
export type Goal = 'lose' | 'maintain' | 'gain'

export interface Macros {
  kcal: number
  protein: number
  fat: number
  carbs: number
  /** Клетчатка, г (необязательно: у старых записей и продуктов её нет). */
  fiber?: number
}

export interface BodyParams {
  sex: Sex
  age: number // лет
  heightCm: number
  weightKg: number
  activity: Activity
  goal: Goal
}

/** Коэффициенты активности (стандартные для формулы Миффлина — Сан Жеора). */
export const ACTIVITY_FACTORS: Record<Activity, number> = {
  minimal: 1.2, // сидячая работа, без тренировок
  light: 1.375, // 1–3 тренировки в неделю
  moderate: 1.55, // 3–5 тренировок в неделю
  high: 1.725, // 6–7 тренировок в неделю
  extreme: 1.9, // тяжёлый физический труд или 2 тренировки в день
}

export const ACTIVITY_LABELS: Record<Activity, string> = {
  minimal: tr("Минимальная — сидячий образ жизни"),
  light: tr("Низкая — 1–3 тренировки в неделю"),
  moderate: tr("Средняя — 3–5 тренировок в неделю"),
  high: tr("Высокая — 6–7 тренировок в неделю"),
  extreme: tr("Очень высокая — физический труд"),
}

export const GOAL_LABELS: Record<Goal, string> = {
  lose: tr("Похудеть"),
  maintain: tr("Держать вес"),
  gain: tr("Набрать"),
}

/** Поправка калорий к цели: −15 % для похудения, +10 % для набора. */
export const GOAL_FACTORS: Record<Goal, number> = {
  lose: 0.85,
  maintain: 1,
  gain: 1.1,
}

/** Белок, граммов на 1 кг веса тела. */
export const PROTEIN_PER_KG: Record<Goal, number> = {
  lose: 1.8,
  maintain: 1.6,
  gain: 1.8,
}

/** Доля калорий из жиров. Углеводы — всё остальное. */
export const FAT_SHARE = 0.3

/** Нижняя граница калорий при похудении, чтобы норма не стала опасно маленькой. */
export const MIN_KCAL: Record<Sex, number> = { male: 1500, female: 1200 }

export const KCAL_PER_GRAM = { protein: 4, fat: 9, carbs: 4 } as const

/** Базовый обмен (ккал/сутки) по формуле Миффлина — Сан Жеора. */
export function bmr(p: Pick<BodyParams, 'sex' | 'age' | 'heightCm' | 'weightKg'>): number {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age
  return p.sex === 'male' ? base + 5 : base - 161
}

/** Суточный расход с учётом активности (без поправки на цель). */
export function tdee(p: BodyParams): number {
  return bmr(p) * ACTIVITY_FACTORS[p.activity]
}

/** Норма калорий и БЖУ. Калории округляются до 10, граммы — до целых. */
export function calcTargets(p: BodyParams): Macros {
  let kcal = tdee(p) * GOAL_FACTORS[p.goal]
  if (p.goal === 'lose') kcal = Math.max(kcal, MIN_KCAL[p.sex])
  kcal = Math.round(kcal / 10) * 10

  const protein = Math.round(PROTEIN_PER_KG[p.goal] * p.weightKg)
  const fat = Math.round((kcal * FAT_SHARE) / KCAL_PER_GRAM.fat)
  const restKcal = kcal - protein * KCAL_PER_GRAM.protein - fat * KCAL_PER_GRAM.fat
  const carbs = Math.max(0, Math.round(restKcal / KCAL_PER_GRAM.carbs))

  return { kcal, protein, fat, carbs }
}

/** Проверка введённых параметров. Возвращает текст ошибки или null. */
export function validateBody(p: Partial<BodyParams>): string | null {
  if (!p.sex) return tr("Выберите пол")
  if (!p.age || p.age < 14 || p.age > 100) return tr("Возраст — от 14 до 100 лет")
  if (!p.heightCm || p.heightCm < 120 || p.heightCm > 230) return tr("Рост — от 120 до 230 см")
  if (!p.weightKg || p.weightKg < 30 || p.weightKg > 300) return tr("Вес — от 30 до 300 кг")
  if (!p.activity) return tr("Выберите активность")
  if (!p.goal) return tr("Выберите цель")
  return null
}
