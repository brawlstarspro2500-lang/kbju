// Google Gemini API (бесплатный тариф). Запрос идёт прямо из браузера на сервер Google.
// Ключ передаётся только в заголовке x-goog-api-key — не в адресе, не в логах.
import { tr } from '../i18n'
import { parseFoodJson } from './parse'
import { fetchWithRetry } from './http'
import { askAssistant, type GeminiContent } from './assistant'
import { parseScore, scorePrompt, SCORE_SCHEMA, SCORE_SYSTEM, type DayScoreInput } from './score'
import { AiError, type AiCallOptions, type AiImage, type AiProvider } from './types'

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/'
const TIMEOUT_MS = 45000

export const SYSTEM = `Ты — помощник по подсчёту калорий. По фото еды определи каждый отдельный продукт или блюдо на фото.
Для каждого укажи:
- name: короткое название на русском (например, «Гречка отварная», «Куриная грудка жареная»);
- grams: примерный вес съедаемой порции в граммах (оценивай по размеру тарелки, приборов, упаковки);
- kcal100, protein100, fat100, carbs100, fiber100: калории, белки, жиры, углеводы и клетчатка на 100 г ГОТОВОГО продукта, по типичным справочным значениям;
- sugar100, satFat100 (г) и sodium100 (мг): сахар, насыщенные жиры и натрий на 100 г — ТОЛЬКО если знаешь типичное значение; иначе не указывай (не выдумывай);
- confidence: high, medium или low — насколько ты уверен в продукте и весе.
- gramsMin, gramsMax: если вес порции трудно оценить, укажи разумный диапазон (gramsMin ≤ grams ≤ gramsMax); если уверен — не указывай.
dishName — общее название блюда, если это одно блюдо из нескольких ингредиентов (например, «Плов с курицей»); иначе пусто.
category — breakfast, lunch, dinner или snack: к какому приёму пищи блюдо больше подходит; если неясно — не указывай.
question — один короткий уточняющий вопрос пользователю, только если без ответа ошибка будет большой (например, «Сколько примерно ложек масла?»); иначе пусто.
Если в подписи пользователя указан вес, способ приготовления или масло — обязательно учти это (вес из подписи важнее твоей оценки).
Соусы, масло и напитки, если они видны или упомянуты, — отдельными позициями.
Если на фото нет еды или напитков, верни isFood: false и пустой список items.
comment — одна короткая фраза на русском, если есть важная оговорка (иначе пусто).
Отвечай только JSON по схеме.`

export const SYSTEM_TEXT = `Ты — помощник по подсчёту калорий. Пользователь пишет по-русски, что он съел или выпил.
Разбей описание на отдельные продукты, блюда и напитки. Для каждого укажи:
- name: короткое понятное название на русском (для блюд из ресторанов — с названием сети, например «Дабл Биг Тейсти (Вкусно — и точка)» или «Биг Мак (McDonald's)»);
- grams: вес порции в граммах. Если пользователь указал вес или количество (штуки, ложки, стакан, «большая порция») — пересчитай в граммы. Если не указал — возьми стандартную порцию; для блюд сетей фастфуда и упакованных товаров — официальный вес порции;
- kcal100, protein100, fat100, carbs100, fiber100: калории, белки, жиры, углеводы и клетчатка на 100 г. Для блюд сетей и известных товаров используй официальные данные производителя, если ты их знаешь; иначе — типичные справочные значения;
- confidence: high, если уверен в составе и цифрах (например, официальные данные известного блюда); medium — типичная оценка; low — сильно гадаешь.
- gramsMin, gramsMax: если вес порции трудно оценить, укажи разумный диапазон (gramsMin ≤ grams ≤ gramsMax); если уверен — не указывай.
dishName — общее название блюда, если это одно блюдо из нескольких ингредиентов (например, «Плов с курицей»); иначе пусто.
question — один короткий уточняющий вопрос пользователю, только если без ответа ошибка будет большой (например, «Сколько примерно ложек масла?»); иначе пусто.
Напитки (кофе, сок, газировка) — тоже позиции, если указаны. Соусы и масло — отдельно, если упомянуты.
Если в тексте нет еды или напитков — isFood: false и пустой items.
comment — одна короткая фраза на русском, если есть важная оговорка (например, «размер картошки не указан — взята средняя»), иначе пусто.
Отвечай только JSON по схеме.`

export const SCHEMA = {
  type: 'object',
  properties: {
    isFood: { type: 'boolean' },
    dishName: { type: 'string' },
    question: { type: 'string' },
    category: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'] },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          grams: { type: 'number' },
          gramsMin: { type: 'number' },
          gramsMax: { type: 'number' },
          kcal100: { type: 'number' },
          protein100: { type: 'number' },
          fat100: { type: 'number' },
          carbs100: { type: 'number' },
          fiber100: { type: 'number' },
          sugar100: { type: 'number' },
          satFat100: { type: 'number' },
          sodium100: { type: 'number' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['name', 'grams', 'kcal100', 'protein100', 'fat100', 'carbs100', 'confidence'],
      },
    },
    comment: { type: 'string' },
  },
  required: ['isFood', 'items'],
}

interface GeminiError {
  error?: { code?: number; message?: string; status?: string; details?: { reason?: string }[] }
}

/** Перевод ошибок Google в понятные сообщения. Текст ключа сюда никогда не попадает. */
export function mapGeminiError(status: number, body: GeminiError | null): AiError {
  const e = body?.error
  const reasons = (e?.details ?? []).map((d) => d?.reason).filter(Boolean)
  const msg = (e?.message ?? '').toLowerCase()

  if (reasons.includes('API_KEY_INVALID') || status === 401 || msg.includes('api key not valid'))
    return new AiError('bad_key', tr("Неверный ключ. Проверьте, что скопировали его полностью, или создайте новый в Google AI Studio."))
  if (msg.includes('leaked'))
    return new AiError('bad_key', tr("Google заблокировал этот ключ как утёкший. Удалите его и создайте новый в Google AI Studio."))
  if (status === 429)
    return new AiError(
      'quota',
      tr("Лимит бесплатных запросов исчерпан. Подождите минуту и попробуйте снова. Если не помогает — закончился дневной лимит: он обновляется около 9:00 по нидерландскому времени."),
    )
  if (status === 403)
    return new AiError(
      'forbidden',
      tr("Google не разрешает этому ключу распознавание. Проверьте ключ в Google AI Studio (иногда нужно подтвердить аккаунт) или создайте новый."),
    )
  if (status === 404)
    return new AiError('model_not_found', tr("Модель с таким названием не найдена. Проверьте название модели в Настройках → Распознавание по фото."))
  if (status === 400 && (msg.includes('location') || msg.includes('region') || msg.includes('country')))
    return new AiError('forbidden', tr("Google сообщает, что сервис недоступен в вашем регионе для этого ключа."))
  if (status === 400 && e?.status === 'FAILED_PRECONDITION')
    return new AiError('forbidden', tr("Google отклонил запрос: для этого ключа не выполнено условие (например, бесплатный тариф недоступен). Проверьте ключ в Google AI Studio."))
  if (status >= 500)
    return new AiError('server', tr("Сервер Google временно не отвечает. Попробуйте через минуту."))
  return new AiError('bad_request', tr('Google отклонил запрос (код {c}). Попробуйте ещё раз.', { c: status }))
}

/** Достаёт текст ответа, пропуская «мысли» модели, и проверяет причины блокировки. */
export function extractText(body: unknown): string {
  const b = (body ?? {}) as {
    promptFeedback?: { blockReason?: string }
    candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[]
  }
  if (b.promptFeedback?.blockReason)
    throw new AiError('blocked', tr("Google отказался обрабатывать это фото. Попробуйте другое фото еды."))
  const c = b.candidates?.[0]
  if (!c) throw new AiError('bad_response', tr("ИИ не прислал ответ. Попробуйте ещё раз."))
  const text = (c.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('')
  if (c.finishReason === 'MAX_TOKENS') throw new AiError('truncated', tr("Ответ ИИ оборвался на середине. Попробуйте ещё раз или сфотографируйте меньше блюд за раз."))
  if (c.finishReason && !['STOP', 'FINISH_REASON_UNSPECIFIED'].includes(c.finishReason) && !text)
    throw new AiError('blocked', tr("Google не стал отвечать на это фото. Попробуйте другое фото еды."))
  if (!text.trim()) throw new AiError('bad_response', tr("ИИ прислал пустой ответ. Попробуйте ещё раз."))
  return text
}

/** JSON из текста: иногда модель оборачивает его в ```json … ```. */
export function parseJsonText(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(t)
  } catch {
    throw new AiError('bad_response', tr("ИИ прислал ответ в непонятном виде. Попробуйте ещё раз."))
  }
}

/** Один запрос к Gemini с понятными ошибками. Используется и помощником. */
export async function call(opts: AiCallOptions, body: unknown): Promise<unknown> {
  const fetchFn = opts.fetchFn ?? fetch
  if (!opts.apiKey) throw new AiError('no_key', tr("Сначала добавьте ключ Gemini: Настройки → Распознавание по фото."))
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    throw new AiError('offline', tr("Нет интернета. Распознавание по фото работает только онлайн."))

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort('timeout'), TIMEOUT_MS)
  const onOuterAbort = () => ctrl.abort('cancel')
  opts.signal?.addEventListener('abort', onOuterAbort)
  try {
    let res: Response
    try {
      res = await fetchWithRetry(fetchFn, BASE + encodeURIComponent(opts.model) + ':generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.apiKey },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      })
    } catch (e) {
      if (ctrl.signal.aborted) {
        if (ctrl.signal.reason === 'cancel') throw new AiError('network', tr("Запрос отменён."))
        throw new AiError('timeout', tr("Google не ответил за 45 секунд. Проверьте интернет и попробуйте ещё раз."))
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false)
        throw new AiError('offline', tr("Нет интернета. Распознавание по фото работает только онлайн."))
      void e
      throw new AiError('network', tr("Не удалось связаться с Google. Проверьте интернет и попробуйте ещё раз."))
    }
    let json: unknown = null
    try {
      json = await res.json()
    } catch {
      /* тело не JSON */
    }
    if (!res.ok) throw mapGeminiError(res.status, json as GeminiError)
    return json
  } finally {
    clearTimeout(timer)
    opts.signal?.removeEventListener('abort', onOuterAbort)
  }
}

export const gemini: AiProvider = {
  id: 'gemini',
  title: 'Google Gemini',
  defaultModel: 'gemini-3.5-flash-lite',

  async recognize(image: AiImage, caption: string, opts: AiCallOptions) {
    const parts: unknown[] = [{ inlineData: { mimeType: image.mimeType, data: image.base64 } }]
    const c = caption.trim().slice(0, 500)
    parts.push({ text: c ? `Подпись пользователя: «${c}»` : 'Подписи нет. Оцени по фото.' })
    const json = await call(opts, {
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: SCHEMA,
        temperature: 0.2,
        maxOutputTokens: 4096,
      },
    })
    return parseFoodJson(parseJsonText(extractText(json)))
  },

  async recognizeText(text: string, opts: AiCallOptions) {
    const t = text.trim().slice(0, 1000)
    if (!t) throw new AiError('no_food', tr("Напишите, что вы съели."))
    const json = await call(opts, {
      systemInstruction: { parts: [{ text: SYSTEM_TEXT }] },
      contents: [{ role: 'user', parts: [{ text: t }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: SCHEMA,
        temperature: 0.2,
        maxOutputTokens: 4096,
      },
    })
    return parseFoodJson(parseJsonText(extractText(json)))
  },

  async scoreDay(input: DayScoreInput, opts: AiCallOptions) {
    const json = await call(opts, {
      systemInstruction: { parts: [{ text: SCORE_SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: scorePrompt(input) }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: SCORE_SCHEMA, temperature: 0.2, maxOutputTokens: 2048 },
    })
    return parseScore(parseJsonText(extractText(json)))
  },

  assistantTurn(history, userText, tools, opts, cfg) {
    return askAssistant(history as GeminiContent[], userText, tools, opts, cfg)
  },

  async check(opts: AiCallOptions) {
    // Настоящий крошечный запрос: проверяет и ключ, и доступ к модели, и бесплатный тариф.
    const json = await call(opts, {
      contents: [{ role: 'user', parts: [{ text: 'Ответь одним словом: ок' }] }],
      generationConfig: { maxOutputTokens: 16, temperature: 0 },
    })
    const c = (json as { candidates?: unknown[] })?.candidates
    if (!Array.isArray(c)) throw new AiError('bad_response', tr("Google ответил, но не так, как ожидалось. Попробуйте ещё раз."))
  },
}
