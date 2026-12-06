// Проверка ответа ИИ. Ничему не верим на слово: типы, диапазоны, разумность.
import { tr } from '../i18n'
import { validateGrams, validatePer100 } from '../lib/food'
import { AiError, type AiFoodItem, type AiResult, type Confidence, type FoodSource } from './types'

function num(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

const CONF: Confidence[] = ['high', 'medium', 'low']
const round1 = (n: number) => Math.round(n * 10) / 10

/**
 * Разбор JSON от ИИ в список продуктов.
 * Ожидаемая форма: { isFood: boolean, items: [{ name, grams, kcal100, protein100, fat100, carbs100, confidence }], comment? }
 */
export function parseFoodJson(data: unknown): AiResult {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new AiError('bad_response', tr("ИИ прислал ответ в непонятном виде. Попробуйте ещё раз."))
  const d = data as Record<string, unknown>
  const rawItems = Array.isArray(d.items) ? d.items : []
  if (d.isFood === false && rawItems.length === 0) throw new AiError('no_food', tr("ИИ не нашёл здесь еды. Сфотографируйте тарелку поближе или опишите блюдо подробнее."))

  const items: AiFoodItem[] = []
  let dropped = 0
  for (const raw of rawItems.slice(0, 20)) {
    if (!raw || typeof raw !== 'object') {
      dropped++
      continue
    }
    const r = raw as Record<string, unknown>
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 80) : ''
    const grams = num(r.grams)
    const per100 = { kcal: num(r.kcal100), protein: num(r.protein100), fat: num(r.fat100), carbs: num(r.carbs100) }
    const fiber = num(r.fiber100)
    const satFat = num(r.satFat100)
    const sugar = num(r.sugar100)
    const sodium = num(r.sodium100)
    if (!name || validateGrams(grams) !== null || validatePer100({
      kcal: per100.kcal ?? undefined,
      protein: per100.protein ?? undefined,
      fat: per100.fat ?? undefined,
      carbs: per100.carbs ?? undefined,
    }) !== null) {
      dropped++
      continue
    }
    const confidence = CONF.includes(r.confidence as Confidence) ? (r.confidence as Confidence) : 'low'
    // Диапазон веса: берём, только если он осмысленный (мин ≤ оценка ≤ макс).
    const gMin = num(r.gramsMin)
    const gMax = num(r.gramsMax)
    const g = Math.round(grams!)
    const range = gMin !== null && gMax !== null && gMin > 0 && gMin <= g && g <= gMax && gMax <= 5000 && gMax > gMin ? { gramsMin: Math.round(gMin), gramsMax: Math.round(gMax) } : {}
    items.push({
      name,
      grams: g,
      ...range,
      per100: {
        kcal: Math.round(per100.kcal!),
        protein: round1(per100.protein!),
        fat: round1(per100.fat!),
        carbs: round1(per100.carbs!),
        ...(fiber !== null && fiber >= 0 && fiber <= 100 ? { fiber: round1(fiber) } : {}),
        // Насыщенные жиры не больше всех жиров, сахар не больше углеводов; натрий — мг на 100 г (до 40 000)
        ...(satFat !== null && satFat >= 0 && satFat <= per100.fat! + 0.05 ? { satFat: round1(satFat) } : {}),
        ...(sugar !== null && sugar >= 0 && sugar <= per100.carbs! + 0.05 ? { sugar: round1(sugar) } : {}),
        ...(sodium !== null && sodium >= 0 && sodium <= 40000 ? { sodium: Math.round(sodium) } : {}),
      },
      confidence,
      ...(['my', 'off', 'ai'].includes(r.source as string) ? { source: r.source as FoodSource } : {}),
    })
  }
  if (items.length === 0) {
    if (dropped > 0) throw new AiError('bad_response', tr("ИИ прислал неправдоподобные цифры. Попробуйте ещё раз или добавьте подпись к фото."))
    throw new AiError('no_food', tr("ИИ не нашёл здесь еды. Сфотографируйте тарелку поближе или опишите блюдо подробнее."))
  }
  const comment = typeof d.comment === 'string' && d.comment.trim() ? d.comment.trim().slice(0, 300) : undefined
  const dishName = typeof d.dishName === 'string' && d.dishName.trim() ? d.dishName.trim().slice(0, 80) : undefined
  const question = typeof d.question === 'string' && d.question.trim() ? d.question.trim().slice(0, 200) : undefined
  const category = (['breakfast', 'lunch', 'dinner', 'snack'] as const).find((c) => c === d.category)
  return { items, dropped, comment, ...(category ? { category } : {}), ...(dishName ? { dishName } : {}), ...(question ? { question } : {}) }
}
