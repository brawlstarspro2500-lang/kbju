// Общие типы распознавания еды по фото. Не зависят от провайдера (Gemini или другой).
import type { Per100 } from '../lib/food'
import type { DayScoreInput, DayScoreResult } from './score'
import type { AssistantConfig, AssistantTools, AssistantTurn } from './assistant'

export type Confidence = 'high' | 'medium' | 'low'

export interface AiFoodItem {
  name: string
  /** Примерный вес порции на фото, г. */
  grams: number
  /** Диапазон оценки веса, если порция неясна. */
  gramsMin?: number
  gramsMax?: number
  /** Примерные КБЖУ на 100 г. */
  per100: Per100
  confidence: Confidence
  /** Откуда цифры: ваши продукты, Open Food Facts или оценка ИИ. */
  source?: FoodSource
}

export type FoodSource = 'my' | 'off' | 'ai'

export interface AiResult {
  items: AiFoodItem[]
  /** Сколько позиций из ответа ИИ отброшено как явно неверные. */
  dropped: number
  /** Короткий комментарий ИИ (необязательно). */
  comment?: string
  /** Название блюда целиком («Плов с курицей»), если на фото одно блюдо из нескольких ингредиентов. */
  dishName?: string
  /** Приём пищи, к которому блюдо больше подходит (если ИИ уверен). */
  category?: 'breakfast' | 'lunch' | 'dinner' | 'snack'
  /** Уточняющий вопрос ИИ, если без ответа оценка будет сильно неточной. */
  question?: string
  /** Результат демо-режима (не настоящий ИИ). */
  demo?: boolean
}

export type AiErrorKind =
  | 'no_key'
  | 'offline'
  | 'network'
  | 'timeout'
  | 'bad_key'
  | 'forbidden'
  | 'quota'
  | 'model_not_found'
  | 'server'
  | 'blocked'
  | 'truncated'
  | 'bad_response'
  | 'no_food'
  | 'bad_request'

export class AiError extends Error {
  constructor(
    public kind: AiErrorKind,
    message: string,
  ) {
    super(message)
    this.name = 'AiError'
  }
}

export interface AiImage {
  /** Картинка в base64 без префикса data:. */
  base64: string
  mimeType: string
}

export interface AiCallOptions {
  apiKey: string
  model: string
  signal?: AbortSignal
  fetchFn?: typeof fetch
}

/** Любой провайдер ИИ должен уметь это. Чтобы сменить провайдера — напишите новый модуль с этим интерфейсом. */
export interface AiProvider {
  id: string
  title: string
  defaultModel: string
  recognize(image: AiImage, caption: string, opts: AiCallOptions): Promise<AiResult>
  /** КБЖУ по текстовому описанию («дабл биг тейсти и картошка фри»). */
  recognizeText(text: string, opts: AiCallOptions): Promise<AiResult>
  /** Оценка дня 1–100 с коротким выводом и советами. */
  scoreDay(input: DayScoreInput, opts: AiCallOptions): Promise<DayScoreResult>
  /** Маленький пробный запрос: ключ рабочий и модель доступна. */
  check(opts: AiCallOptions): Promise<void>
  /** Один ответ помощника (с вызовами функций приложения). История — в формате этого провайдера. */
  assistantTurn(history: unknown[], userText: string, tools: AssistantTools, opts: AiCallOptions, cfg: AssistantConfig): Promise<AssistantTurn>
}
