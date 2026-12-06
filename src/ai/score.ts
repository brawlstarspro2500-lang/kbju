import { tr } from '../i18n'
// Оценка дня 1–100: насколько полезно вы питались. Не зависит от провайдера ИИ.
import { AiError } from './types'

export interface DayScoreInput {
  date: string
  isToday: boolean
  goal: 'lose' | 'maintain' | 'gain' | null
  targets: { kcal: number; protein: number; fat: number; carbs: number } | null
  totals: { kcal: number; protein: number; fat: number; carbs: number }
  items: { meal: string; name: string; grams: number; kcal: number }[]
  waterMl?: number
  waterGoalMl?: number
  lang?: 'ru' | 'en'
}

export interface DayScoreResult {
  score: number
  summary: string
  tips: string[]
}

/** Текст для ИИ: только то, что нужно для оценки. */
export function scorePrompt(d: DayScoreInput): string {
  const r = (n: number) => Math.round(n)
  const lines = d.items.map((i) => `- ${i.meal}: ${i.name}, ${r(i.grams)} г, ~${r(i.kcal)} ккал`).join('\n')
  const goal = d.goal === 'lose' ? 'похудеть' : d.goal === 'gain' ? 'набрать вес' : d.goal === 'maintain' ? 'держать вес' : 'не указана'
  return [
    `Дата: ${d.date}${d.isToday ? ' (день ещё не закончился — оценивай то, что уже съедено, и учти это в выводе)' : ''}.`,
    `Цель: ${goal}.`,
    d.targets ? `Норма: ${r(d.targets.kcal)} ккал, Б ${r(d.targets.protein)} г, Ж ${r(d.targets.fat)} г, У ${r(d.targets.carbs)} г.` : 'Норма не задана.',
    `Съедено: ${r(d.totals.kcal)} ккал, Б ${r(d.totals.protein)} г, Ж ${r(d.totals.fat)} г, У ${r(d.totals.carbs)} г.`,
    d.waterGoalMl ? `Вода: ${r(d.waterMl ?? 0)} из ${r(d.waterGoalMl)} мл.` : '',
    'Что съедено:',
    lines || '- ничего не записано',
    d.lang === 'en' ? 'Write summary and tips in English.' : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export const SCORE_SYSTEM = `Ты — доброжелательный нутрициолог. Оцени, насколько полезно человек питался за день, по шкале от 1 до 100.
Учитывай: качество продуктов (цельные продукты, овощи, фрукты, белок, клетчатка — плюс; фастфуд, сладости, сладкие напитки, переработанное мясо, много жареного — минус), соответствие калорий и БЖУ норме и цели, разнообразие, распределение по приёмам пищи, воду (если указана).
90–100 — отлично, 70–89 — хорошо, 50–69 — средне, ниже 50 — стоит многое поменять.
summary — 1–2 коротких предложения на русском, без морализаторства.
tips — до 3 конкретных советов на завтра (или на остаток дня, если день не закончился), каждый не длиннее одного предложения.
Это не медицинская рекомендация. Отвечай только JSON по схеме.`

export const SCORE_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'integer', minimum: 1, maximum: 100 },
    summary: { type: 'string' },
    tips: { type: 'array', items: { type: 'string' } },
  },
  required: ['score', 'summary', 'tips'],
}

/** Проверка ответа ИИ: число 1–100, текст разумной длины. */
export function parseScore(data: unknown): DayScoreResult {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>
  const raw = typeof d.score === 'string' ? Number(d.score) : d.score
  if (typeof raw !== 'number' || !Number.isFinite(raw)) throw new AiError('bad_response', 'ИИ не прислал оценку. Попробуйте ещё раз.')
  const score = Math.min(100, Math.max(1, Math.round(raw)))
  const summary = typeof d.summary === 'string' ? d.summary.trim().slice(0, 400) : ''
  const tips = (Array.isArray(d.tips) ? d.tips : [])
    .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    .map((t) => t.trim().slice(0, 200))
    .slice(0, 3)
  return { score, summary, tips }
}

/** Отпечаток записей дня: если записи поменялись, оценку надо обновить. */
export function entriesHash(items: { name: string; grams: number }[], extra = ''): string {
  const s = items.map((i) => `${i.name}|${Math.round(i.grams)}`).sort().join(';') + '#' + extra
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

export function scoreLabel(score: number): string {
  if (score >= 90) return tr('Отлично')
  if (score >= 70) return tr('Хорошо')
  if (score >= 50) return tr('Средне')
  return tr('Есть над чем поработать')
}
