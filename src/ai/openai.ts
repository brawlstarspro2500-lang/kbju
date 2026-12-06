// OpenAI (платный, ключ пользователя). Responses API, запросы прямо из браузера.
import { tr } from '../i18n'
import type { AssistantConfig, AssistantTools, AssistantTurn } from './assistant'
import { assistantSystem, MAX_TOOL_ROUNDS, runTool, toolDefs, trimAtUserText } from './assistant'
import { parseJsonText } from './gemini'
import { fetchWithRetry } from './http'
import { parseFoodJson } from './parse'
import { captionText, FOOD_SCHEMA, PHOTO_SYSTEM, SCORE_SCHEMA, SCORE_SYSTEM, scorePrompt, TEXT_SYSTEM } from './prompts'
import { parseScore, type DayScoreInput } from './score'
import { forOpenAI } from './schema'
import { AiError, type AiCallOptions, type AiImage, type AiProvider } from './types'

const URL = 'https://api.openai.com/v1/responses'
const TIMEOUT_MS = 60_000

type Item = Record<string, unknown>

export function mapOpenAiError(status: number, body: { error?: { code?: string; message?: string } } | null): AiError {
  const code = body?.error?.code ?? ''
  if (status === 401 || code === 'invalid_api_key') return new AiError('bad_key', tr("Неверный ключ OpenAI. Проверьте его на platform.openai.com или создайте новый."))
  if (code === 'insufficient_quota') return new AiError('quota', tr("На счёте OpenAI закончились средства или достигнут лимит трат."))
  if (status === 429) return new AiError('quota', tr("Лимит запросов OpenAI исчерпан. Подождите минуту."))
  if (status === 403) return new AiError('forbidden', tr("У ключа OpenAI нет доступа к этой модели или региону."))
  if (status === 404 || code === 'model_not_found') return new AiError('model_not_found', tr("Модель OpenAI с таким названием не найдена. Проверьте её в Настройках → ИИ."))
  if (status >= 500) return new AiError('server', tr("Сервер OpenAI временно не отвечает. Попробуйте позже."))
  return new AiError('bad_request', tr('OpenAI отклонил запрос (код {c}). Проверьте название модели.', { c: status }))
}

async function post(opts: AiCallOptions, body: unknown): Promise<{ output?: Item[]; status?: string; incomplete_details?: { reason?: string } }> {
  if (!opts.apiKey) throw new AiError('no_key', tr("Добавьте ключ OpenAI: Настройки → ИИ."))
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new AiError('offline', tr("Нет интернета. ИИ работает только онлайн."))
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort('timeout'), TIMEOUT_MS)
  const onAbort = () => ctrl.abort('cancel')
  opts.signal?.addEventListener('abort', onAbort)
  try {
    let res: Response
    try {
      res = await fetchWithRetry(opts.fetchFn ?? fetch, URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${opts.apiKey}` },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      })
    } catch {
      if (ctrl.signal.aborted) throw new AiError(ctrl.signal.reason === 'cancel' ? 'network' : 'timeout', ctrl.signal.reason === 'cancel' ? tr("Запрос отменён.") : tr("OpenAI не ответил вовремя."))
      throw new AiError('network', tr("Не удалось связаться с OpenAI. Проверьте интернет."))
    }
    let json: unknown = null
    try {
      json = await res.json()
    } catch {
      /* не JSON */
    }
    if (!res.ok) throw mapOpenAiError(res.status, json as never)
    return json as never
  } finally {
    clearTimeout(timer)
    opts.signal?.removeEventListener('abort', onAbort)
  }
}

/** Текст ответа модели (без «мыслей»); отказ и обрыв — понятные ошибки. */
export function outputText(r: { output?: Item[]; status?: string; incomplete_details?: { reason?: string } }): string {
  let text = ''
  for (const it of r.output ?? []) {
    if (it.type !== 'message') continue
    for (const c of (it.content as Item[]) ?? []) {
      if (c.type === 'refusal') throw new AiError('blocked', tr("OpenAI отказался отвечать на этот запрос."))
      if (c.type === 'output_text' && typeof c.text === 'string') text += c.text
    }
  }
  if (r.status === 'incomplete' && r.incomplete_details?.reason === 'max_output_tokens') throw new AiError('truncated', tr("Ответ оборвался. Попробуйте ещё раз."))
  return text
}

async function jsonCall(opts: AiCallOptions, system: string, content: Item[], schema: Record<string, unknown>, name: string) {
  const r = await post(opts, {
    model: opts.model,
    instructions: system,
    input: [{ role: 'user', content }],
    text: { format: { type: 'json_schema', name, schema: forOpenAI(schema), strict: true } },
    max_output_tokens: 8000,
    store: false,
  })
  const text = outputText(r)
  if (!text.trim()) throw new AiError('bad_response', tr("OpenAI прислал пустой ответ. Попробуйте ещё раз."))
  return parseJsonText(text)
}

export const openai: AiProvider = {
  id: 'openai',
  title: 'OpenAI',
  defaultModel: 'gpt-6-luna',

  async recognize(image: AiImage, caption: string, opts: AiCallOptions) {
    return parseFoodJson(
      await jsonCall(opts, PHOTO_SYSTEM, [{ type: 'input_image', image_url: `data:${image.mimeType};base64,${image.base64}` }, { type: 'input_text', text: captionText(caption) }], FOOD_SCHEMA, 'food'),
    )
  },

  async recognizeText(text: string, opts: AiCallOptions) {
    const t = text.trim().slice(0, 1000)
    if (!t) throw new AiError('no_food', tr("Напишите, что вы съели."))
    return parseFoodJson(await jsonCall(opts, TEXT_SYSTEM, [{ type: 'input_text', text: t }], FOOD_SCHEMA, 'food'))
  },

  async scoreDay(input: DayScoreInput, opts: AiCallOptions) {
    return parseScore(await jsonCall(opts, SCORE_SYSTEM, [{ type: 'input_text', text: scorePrompt(input) }], SCORE_SCHEMA, 'day_score'))
  },

  async check(opts: AiCallOptions) {
    await post(opts, { model: opts.model, input: tr("Ответь одним словом: ок"), max_output_tokens: 16, store: false })
  },

  async assistantTurn(history: unknown[], userText: string, tools: AssistantTools, opts: AiCallOptions, cfg: AssistantConfig): Promise<AssistantTurn> {
    const defs = toolDefs(cfg.diaryAccess).map((d) => ({ type: 'function', name: d.name, description: d.description, parameters: d.parameters, strict: false }))
    const input: Item[] = [...trimAtUserText(history as Item[], (m) => m.role === 'user' && typeof m.content === 'string'), { role: 'user', content: userText.trim().slice(0, 2000) }]
    let requests = 0
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const last = round === MAX_TOOL_ROUNDS
      const r = await post(opts, {
        model: opts.model,
        instructions: assistantSystem(cfg.diaryAccess, cfg.lang),
        input,
        tools: defs,
        tool_choice: last ? 'none' : 'auto',
        max_output_tokens: 8000,
        store: false,
        // Без хранения на сервере «мысли» модели передаются обратно в зашифрованном виде.
        include: ['reasoning.encrypted_content'],
      })
      requests++
      const out = r.output ?? []
      input.push(...out)
      const calls = out.filter((it) => it.type === 'function_call')
      if (calls.length === 0 || last) return { reply: outputText(r).trim() || tr("Готово."), history: input, requests }
      for (const c of calls) {
        let args: Record<string, unknown> = {}
        try {
          args = JSON.parse(String(c.arguments ?? '{}'))
        } catch {
          /* битые аргументы — функция вернёт ошибку */
        }
        const res = await runTool(String(c.name), args, tools)
        input.push({ type: 'function_call_output', call_id: c.call_id, output: JSON.stringify(res) })
      }
    }
    throw new AiError('bad_response', tr("Помощник не смог закончить ответ."))
  },
}
