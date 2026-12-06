// ИИ-помощник (чат). «Мозг» — выбранный провайдер ИИ, а искать он может только через функции приложения:
// ваши продукты, база Open Food Facts и данные дня. Сам он ничего не записывает —
// предлагает записи, а вы подтверждаете их на экране проверки.
import { call, extractText } from './gemini'
import { parseFoodJson } from './parse'
import { AiError, type AiCallOptions, type AiResult } from './types'

export interface AssistantTools {
  searchMyFoods(query: string): Promise<unknown>
  searchOpenFoodFacts(query: string): Promise<unknown>
  getDaySummary(): Promise<unknown>
  /** Записи за последние 7 дней — для анализа разнообразия. */
  getWeekSummary(): Promise<unknown>
  /** Показать пользователю предложение записей. Ничего не сохраняет. */
  proposeEntries(result: AiResult, meal: string | undefined): void
}

/** Сообщение в формате Gemini (храним как есть — так требуются «подписи мыслей» модели). */
export type GeminiContent = { role: 'user' | 'model'; parts: Record<string, unknown>[] }

export interface AssistantTurn {
  reply: string
  /** История в формате конкретного провайдера (хранится как есть). */
  history: unknown[]
  /** Сколько запросов к Gemini ушло на этот ответ. */
  requests: number
}

export const MAX_TOOL_ROUNDS = 3

const ASSISTANT_BASE = `Ты — помощник в личном дневнике питания (калории, белки, жиры, углеводы). Отвечай по-русски, коротко и по делу, обычным текстом без markdown-разметки (без звёздочек и решёток).

Что ты умеешь:
1) Отвечать, сколько КБЖУ в продукте или блюде — на 100 г и на обычную порцию.
2) Добавлять съеденное: если пользователь пишет, что он съел или выпил, найди данные и вызови propose_entries. Пользователь сам проверит и подтвердит запись — никогда не пиши, что уже записал или сохранил.
3) Объяснять пищевую ценность и состав блюд, предлагать рецепты и идеи разнообразных приёмов пищи, помогать исправить ошибки распознавания.

Где искать данные — по порядку:
- search_my_foods — продукты и блюда пользователя (самый точный источник, source="my");
- search_open_food_facts — открытая база товаров из магазинов (source="off"). Её результаты бывают неточными или не про то: бери только если название явно совпадает;
- если ничего не подходит (часто так с блюдами ресторанов) — используй свои знания, по возможности официальные данные производителя или сети (source="ai").
В ответе коротко скажи, откуда цифры: «из ваших продуктов», «из базы Open Food Facts» или «моя оценка».
Если вес не указан — возьми обычную порцию и скажи об этом. Приём пищи (meal) передавай, только если пользователь его назвал.
Ты не врач; не давай медицинских советов.`

/** Описание функций приложения — общее для всех провайдеров. */
export interface ToolDef {
  name: string
  description: string
  parameters: Record<string, unknown>
}

const ITEM_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    grams: { type: 'number' },
    kcal100: { type: 'number' },
    protein100: { type: 'number' },
    fat100: { type: 'number' },
    carbs100: { type: 'number' },
    fiber100: { type: 'number' },
    source: { type: 'string', enum: ['my', 'off', 'ai'] },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
  },
  required: ['name', 'grams', 'kcal100', 'protein100', 'fat100', 'carbs100', 'source', 'confidence'],
}

const BASE_TOOLS: ToolDef[] = [
  {
    name: 'search_my_foods',
    description: 'Поиск среди продуктов и блюд, которые пользователь сохранил в приложении. Значения на 100 г.',
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Название' } }, required: ['query'] },
  },
  {
    name: 'search_open_food_facts',
    description: 'Поиск товаров в открытой базе Open Food Facts (в основном упакованные товары из магазинов). Значения на 100 г.',
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Название товара, можно с брендом' } }, required: ['query'] },
  },
  {
    name: 'propose_entries',
    description: 'Предложить пользователю добавить съеденное в дневник. Откроется экран проверки, где он поправит и подтвердит.',
    parameters: {
      type: 'object',
      properties: { meal: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'] }, items: { type: 'array', items: ITEM_SCHEMA } },
      required: ['items'],
    },
  },
]

const DIARY_TOOLS: ToolDef[] = [
  { name: 'get_day_summary', description: 'Сегодняшние записи пользователя, сумма КБЖУ и клетчатки, норма и сколько осталось (если норма включена).', parameters: { type: 'object', properties: {} } },
  { name: 'get_week_summary', description: 'Записи за последние 7 дней по дням — для анализа разнообразия питания.', parameters: { type: 'object', properties: {} } },
]

/** Функции дневника объявляются ТОЛЬКО если пользователь разрешил помощнику доступ к дневнику. */
export function toolDefs(diaryAccess: boolean): ToolDef[] {
  return diaryAccess ? [...BASE_TOOLS, ...DIARY_TOOLS] : BASE_TOOLS
}

export function assistantSystem(diaryAccess: boolean, lang: 'ru' | 'en' = 'ru'): string {
  const diary = diaryAccess
    ? '\nДоступ к дневнику разрешён: get_day_summary — сегодняшний день, get_week_summary — последние 7 дней (для анализа разнообразия).'
    : '\nДоступа к дневнику у тебя нет: если спрашивают про записанное, скажи, что это можно включить в Настройках → ИИ → «Доступ помощника к дневнику».'
  const language = lang === 'en' ? '\nAnswer in English.' : ''
  return ASSISTANT_BASE + diary + language
}


/**
 * Общая обрезка истории для любого провайдера: оставляем последние N реплик пользователя целиком.
 * Резать можно только перед текстовым сообщением пользователя — иначе ответ функции останется без вызова и API вернёт ошибку.
 */
export function trimAtUserText<T>(history: T[], isUserText: (m: T) => boolean, keepUserTurns = 6): T[] {
  const starts: number[] = []
  history.forEach((m, i) => {
    if (isUserText(m)) starts.push(i)
  })
  if (starts.length <= keepUserTurns) return history
  return history.slice(starts[starts.length - keepUserTurns])
}

/** Обрезаем старую историю, чтобы запросы не росли бесконечно. Режем только по сообщениям пользователя. */
export function trimHistory(history: GeminiContent[], keepUserTurns = 6): GeminiContent[] {
  const starts: number[] = []
  history.forEach((c, i) => {
    if (c.role === 'user' && c.parts.some((p) => typeof p.text === 'string')) starts.push(i)
  })
  if (starts.length <= keepUserTurns) return history
  return history.slice(starts[starts.length - keepUserTurns])
}

/** Текст ответа: склеиваем текстовые части, без «мыслей», и убираем markdown-звёздочки. */
export function replyText(content: GeminiContent | undefined): string {
  const t = (content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text as string)
    .join('')
  return t.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '').trim()
}

export async function runTool(name: string, args: Record<string, unknown>, tools: AssistantTools): Promise<Record<string, unknown>> {
  try {
    switch (name) {
      case 'search_my_foods':
        return { results: await tools.searchMyFoods(String(args.query ?? '')) }
      case 'search_open_food_facts': {
        const r = await tools.searchOpenFoodFacts(String(args.query ?? ''))
        return r && typeof r === 'object' && !Array.isArray(r) ? (r as Record<string, unknown>) : { results: r }
      }
      case 'get_day_summary':
        return { summary: await tools.getDaySummary() }
      case 'get_week_summary':
        return { week: await tools.getWeekSummary() }
      case 'propose_entries': {
        const result = parseFoodJson({ isFood: true, items: args.items })
        const meal = typeof args.meal === 'string' ? args.meal : undefined
        tools.proposeEntries(result, meal)
        return { shown_to_user: true, items: result.items.length, dropped_as_implausible: result.dropped }
      }
      default:
        return { error: 'unknown function' }
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'ошибка' }
  }
}

/** Один ответ помощника на сообщение пользователя (с вызовами функций, не больше 3 кругов). */
export interface AssistantConfig {
  diaryAccess: boolean
  lang?: 'ru' | 'en'
}

/** Gemini: один ответ помощника (с вызовами функций, не больше 3 кругов). */
export async function askAssistant(
  history: GeminiContent[],
  userText: string,
  tools: AssistantTools,
  opts: AiCallOptions,
  cfg: AssistantConfig = { diaryAccess: false },
): Promise<AssistantTurn> {
  const defs = toolDefs(cfg.diaryAccess)
  const TOOLS = [{ functionDeclarations: defs.map((d) => ({ name: d.name, description: d.description, parametersJsonSchema: d.parameters })) }]
  const contents: GeminiContent[] = [...trimHistory(history), { role: 'user', parts: [{ text: userText.trim().slice(0, 2000) }] }]
  let requests = 0
  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const lastRound = round === MAX_TOOL_ROUNDS
    const json = (await call(opts, {
      systemInstruction: { parts: [{ text: assistantSystem(cfg.diaryAccess, cfg.lang) }] },
      contents,
      tools: TOOLS,
      // На последнем круге запрещаем функции — модель обязана ответить текстом.
      toolConfig: { functionCallingConfig: { mode: lastRound ? 'NONE' : 'AUTO' } },
      generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
    })) as { candidates?: { content?: GeminiContent; finishReason?: string }[]; promptFeedback?: { blockReason?: string } }
    requests++
    if (json?.promptFeedback?.blockReason) throw new AiError('blocked', 'Google отказался отвечать на это сообщение. Попробуйте сформулировать иначе.')
    const content = json?.candidates?.[0]?.content
    if (!content || !Array.isArray(content.parts)) {
      // Пустой ответ — пусть extractText выдаст понятную ошибку.
      extractText(json)
      throw new AiError('bad_response', 'ИИ не прислал ответ. Попробуйте ещё раз.')
    }
    // Сохраняем ответ модели как есть (вместе с thoughtSignature) — этого требует Gemini 3.
    contents.push({ role: 'model', parts: content.parts })
    const calls = content.parts.filter((p) => p.functionCall && typeof p.functionCall === 'object') as {
      functionCall: { name: string; args?: Record<string, unknown>; id?: string }
    }[]
    if (calls.length === 0 || lastRound) {
      const reply = replyText(content)
      return { reply: reply || 'Готово.', history: contents, requests }
    }
    // Все вызовы одного круга — в одном ответе пользователя.
    const responses = []
    for (const c of calls) {
      const response = await runTool(c.functionCall.name, c.functionCall.args ?? {}, tools)
      responses.push({ functionResponse: { name: c.functionCall.name, response, ...(c.functionCall.id ? { id: c.functionCall.id } : {}) } })
    }
    contents.push({ role: 'user', parts: responses })
  }
  throw new AiError('bad_response', 'Помощник не смог закончить ответ. Попробуйте сформулировать проще.')
}
