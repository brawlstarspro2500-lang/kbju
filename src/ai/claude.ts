// Anthropic Claude (платный, ключ пользователя). Вызов из браузера через официальный SDK.
// Библиотека загружается только при первом обращении — основное приложение остаётся лёгким.
import { tr } from '../i18n'
import type Anthropic from '@anthropic-ai/sdk'
import type { AssistantConfig, AssistantTools, AssistantTurn } from './assistant'
import { assistantSystem, MAX_TOOL_ROUNDS, runTool, toolDefs, trimAtUserText } from './assistant'
import { parseJsonText } from './gemini'
import { parseFoodJson } from './parse'
import { captionText, FOOD_SCHEMA, PHOTO_SYSTEM, SCORE_SCHEMA, SCORE_SYSTEM, scorePrompt, TEXT_SYSTEM } from './prompts'
import { parseScore, type DayScoreInput } from './score'
import { forClaude } from './schema'
import { AiError, type AiCallOptions, type AiImage, type AiProvider } from './types'

type SDK = typeof import('@anthropic-ai/sdk')
let sdk: SDK | null = null
async function load(): Promise<SDK> {
  sdk ??= await import('@anthropic-ai/sdk')
  return sdk
}

/** Модели, у которых есть настройка effort и серверный «запасной» маршрут при отказе. */
const MODERN = /^claude-(opus-5|sonnet-5-5|fable-5|haiku-5-5)/
const FALLBACK_OK = /^claude-(opus-5|sonnet-5-5|fable-5)/

async function client(opts: AiCallOptions) {
  if (!opts.apiKey) throw new AiError('no_key', tr("Добавьте ключ Claude: Настройки → ИИ."))
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new AiError('offline', tr("Нет интернета. ИИ работает только онлайн."))
  const m = await load()
  // dangerouslyAllowBrowser: приложение личное, ключ вводит сам пользователь и он хранится только на его телефоне.
  return {
    m,
    c: new m.default({ apiKey: opts.apiKey, dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 60_000, ...(opts.fetchFn ? { fetch: opts.fetchFn } : {}) }),
  }
}

/** Ошибки SDK → понятные сообщения (сначала самые конкретные). */
function mapError(m: SDK, e: unknown): AiError {
  if (e instanceof AiError) return e
  if (e instanceof m.APIUserAbortError) return new AiError('network', tr("Запрос отменён."))
  if (e instanceof m.AuthenticationError) return new AiError('bad_key', tr("Неверный ключ Claude. Проверьте его в Claude Console или создайте новый."))
  if (e instanceof m.PermissionDeniedError) return new AiError('forbidden', tr("У ключа нет доступа к этой модели Claude."))
  if (e instanceof m.NotFoundError) return new AiError('model_not_found', tr("Модель Claude с таким названием не найдена. Проверьте её в Настройках → ИИ."))
  if (e instanceof m.RateLimitError) return new AiError('quota', tr("Лимит запросов Claude исчерпан. Подождите минуту."))
  if (e instanceof m.PaymentRequiredError) return new AiError('quota', tr("На счёте Claude закончились средства или достигнут лимит трат."))
  if (e instanceof m.BadRequestError) return new AiError('bad_request', tr("Claude отклонил запрос. Проверьте название модели в Настройках → ИИ."))
  if (e instanceof m.APIConnectionTimeoutError) return new AiError('timeout', tr("Claude не ответил вовремя. Попробуйте ещё раз."))
  if (e instanceof m.APIConnectionError) return new AiError('network', tr("Не удалось связаться с Claude. Проверьте интернет."))
  if (e instanceof m.APIError) return new AiError('server', tr("Сервер Claude временно не отвечает. Попробуйте позже."))
  return new AiError('network', tr("Не удалось связаться с Claude."))
}

function extras(model: string, effort: 'low' | 'medium') {
  return {
    ...(FALLBACK_OK.test(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    ...(MODERN.test(model) ? { effort } : {}),
  }
}

/** Ответ в виде JSON по схеме. */
async function jsonCall(opts: AiCallOptions, system: string, content: Anthropic.Beta.BetaContentBlockParam[], schema: Record<string, unknown>): Promise<unknown> {
  const { m, c } = await client(opts)
  try {
    const { betas, fallbacks, effort } = extras(opts.model, 'low')
    const res = await c.beta.messages.create(
      {
        model: opts.model,
        max_tokens: 16000,
        system,
        messages: [{ role: 'user', content }],
        output_config: { ...(effort ? { effort } : {}), format: { type: 'json_schema', schema: forClaude(schema) } },
        ...(betas ? { betas, fallbacks } : {}),
      },
      { signal: opts.signal },
    )
    if (res.stop_reason === 'refusal') throw new AiError('blocked', tr("Claude отказался обрабатывать этот запрос. Попробуйте другое фото или описание."))
    if (res.stop_reason === 'max_tokens') throw new AiError('truncated', tr("Ответ оборвался. Попробуйте ещё раз."))
    const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
    if (!text.trim()) throw new AiError('bad_response', tr("Claude прислал пустой ответ. Попробуйте ещё раз."))
    return parseJsonText(text)
  } catch (e) {
    throw mapError(m, e)
  }
}

export const claude: AiProvider = {
  id: 'claude',
  title: 'Anthropic Claude',
  defaultModel: 'claude-opus-5-5',

  async recognize(image: AiImage, caption: string, opts: AiCallOptions) {
    const json = await jsonCall(
      opts,
      PHOTO_SYSTEM,
      [
        { type: 'image', source: { type: 'base64', media_type: image.mimeType as 'image/jpeg', data: image.base64 } },
        { type: 'text', text: captionText(caption) },
      ],
      FOOD_SCHEMA,
    )
    return parseFoodJson(json)
  },

  async recognizeText(text: string, opts: AiCallOptions) {
    const t = text.trim().slice(0, 1000)
    if (!t) throw new AiError('no_food', tr("Напишите, что вы съели."))
    return parseFoodJson(await jsonCall(opts, TEXT_SYSTEM, [{ type: 'text', text: t }], FOOD_SCHEMA))
  },

  async scoreDay(input: DayScoreInput, opts: AiCallOptions) {
    return parseScore(await jsonCall(opts, SCORE_SYSTEM, [{ type: 'text', text: scorePrompt(input) }], SCORE_SCHEMA))
  },

  async check(opts: AiCallOptions) {
    const { m, c } = await client(opts)
    try {
      await c.messages.create({ model: opts.model, max_tokens: 16, messages: [{ role: 'user', content: tr("Ответь одним словом: ок") }] }, { signal: opts.signal })
    } catch (e) {
      throw mapError(m, e)
    }
  },

  async assistantTurn(history: unknown[], userText: string, tools: AssistantTools, opts: AiCallOptions, cfg: AssistantConfig): Promise<AssistantTurn> {
    const { m, c } = await client(opts)
    const defs: Anthropic.Beta.BetaTool[] = toolDefs(cfg.diaryAccess).map((d) => ({ name: d.name, description: d.description, input_schema: d.parameters as Anthropic.Beta.BetaTool.InputSchema }))
    const messages = [...trimAtUserText(history as Anthropic.Beta.BetaMessageParam[], (m) => m.role === 'user' && typeof m.content === 'string'), { role: 'user' as const, content: userText.trim().slice(0, 2000) }]
    const { betas, fallbacks, effort } = extras(opts.model, 'medium')
    let requests = 0
    try {
      for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
        const last = round === MAX_TOOL_ROUNDS
        const res = await c.beta.messages.create(
          {
            model: opts.model,
            max_tokens: 16000,
            system: assistantSystem(cfg.diaryAccess, cfg.lang),
            messages,
            tools: defs,
            tool_choice: { type: last ? 'none' : 'auto' },
            ...(effort ? { output_config: { effort } } : {}),
            ...(betas ? { betas, fallbacks } : {}),
          },
          { signal: opts.signal },
        )
        requests++
        if (res.stop_reason === 'refusal') throw new AiError('blocked', tr("Claude отказался отвечать на это сообщение."))
        // Ответ модели сохраняем целиком (в т.ч. блоки мышления) — так требует API.
        messages.push({ role: 'assistant', content: res.content })
        const uses = res.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
        if (uses.length === 0 || last) {
          const reply = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim()
          return { reply: reply || tr("Готово."), history: messages, requests }
        }
        const results: Anthropic.Beta.BetaToolResultBlockParam[] = []
        for (const u of uses) {
          const r = await runTool(u.name, (u.input ?? {}) as Record<string, unknown>, tools)
          results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(r), ...('error' in r ? { is_error: true } : {}) })
        }
        messages.push({ role: 'user', content: results })
      }
    } catch (e) {
      throw mapError(m, e)
    }
    throw new AiError('bad_response', tr("Помощник не смог закончить ответ."))
  },
}
