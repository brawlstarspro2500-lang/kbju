// Общие инструкции и схемы ответа для всех провайдеров ИИ.
export { SYSTEM as PHOTO_SYSTEM, SYSTEM_TEXT as TEXT_SYSTEM, SCHEMA as FOOD_SCHEMA } from './gemini'
export { SCORE_SYSTEM, SCORE_SCHEMA, scorePrompt } from './score'

/** Подпись к фото для ИИ. */
export function captionText(caption: string): string {
  const c = caption.trim().slice(0, 500)
  return c ? `Подпись пользователя: «${c}»` : 'Подписи нет. Оцени по фото.'
}
