import { describe, expect, it } from 'vitest'
import { parseFoodJson } from './parse'
import { extractText, gemini, mapGeminiError, parseJsonText } from './gemini'
import { AiError } from './types'

const item = { name: 'Гречка отварная', grams: 200, kcal100: 110, protein100: 4.2, fat100: 1.1, carbs100: 21.3, confidence: 'high' }

function kind(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    return (e as AiError).kind
  }
  return 'no error'
}

describe('разбор ответа ИИ', () => {
  it('нормальный ответ', () => {
    const r = parseFoodJson({ isFood: true, items: [item, { ...item, name: 'Масло', grams: 10, kcal100: 899, protein100: 0, fat100: 99.9, carbs100: 0 }] })
    expect(r.items).toHaveLength(2)
    expect(r.items[0]).toEqual({ name: 'Гречка отварная', grams: 200, per100: { kcal: 110, protein: 4.2, fat: 1.1, carbs: 21.3 }, confidence: 'high' })
    expect(r.dropped).toBe(0)
  })
  it('числа строками и с запятой, округление', () => {
    const r = parseFoodJson({ isFood: true, items: [{ ...item, grams: '152.6', kcal100: '110,4', protein100: 4.234 }] })
    expect(r.items[0].grams).toBe(153)
    expect(r.items[0].per100).toMatchObject({ kcal: 110, protein: 4.2 })
  })
  it('отбрасывает неправдоподобное и считает отброшенное', () => {
    const r = parseFoodJson({
      isFood: true,
      items: [item, { ...item, kcal100: 5000 }, { ...item, grams: -5 }, { ...item, name: '' }, { ...item, protein100: 'много' }, 'мусор', null],
    })
    expect(r.items).toHaveLength(1)
    expect(r.dropped).toBe(6)
  })
  it('неизвестная уверенность → low', () => {
    expect(parseFoodJson({ isFood: true, items: [{ ...item, confidence: 'very' }] }).items[0].confidence).toBe('low')
  })
  it('нет еды', () => {
    expect(kind(() => parseFoodJson({ isFood: false, items: [] }))).toBe('no_food')
    expect(kind(() => parseFoodJson({ isFood: true, items: [] }))).toBe('no_food')
  })
  it('всё отброшено — не «нет еды», а плохой ответ', () => {
    expect(kind(() => parseFoodJson({ isFood: true, items: [{ ...item, kcal100: 9999 }] }))).toBe('bad_response')
  })
  it('мусор вместо объекта', () => {
    expect(kind(() => parseFoodJson(null))).toBe('bad_response')
    expect(kind(() => parseFoodJson([item]))).toBe('bad_response')
    expect(kind(() => parseFoodJson('текст'))).toBe('bad_response')
  })
  it('не больше 20 позиций, длинные названия обрезаются', () => {
    const r = parseFoodJson({ isFood: true, items: Array.from({ length: 30 }, () => ({ ...item, name: 'х'.repeat(200) })) })
    expect(r.items).toHaveLength(20)
    expect(r.items[0].name).toHaveLength(80)
  })
})

describe('ответ Gemini', () => {
  const ok = (text: string, extra = {}) => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] }, ...extra }] })
  it('пропускает «мысли» модели', () => {
    const body = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'думаю…', thought: true }, { text: '{"a":1}' }] } }] }
    expect(extractText(body)).toBe('{"a":1}')
  })
  it('блокировка запроса', () => expect(kind(() => extractText({ promptFeedback: { blockReason: 'SAFETY' } }))).toBe('blocked'))
  it('ответ оборвался', () => expect(kind(() => extractText({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{"isF' }] } }] }))).toBe('truncated'))
  it('отказ без текста', () => expect(kind(() => extractText({ candidates: [{ finishReason: 'SAFETY' }] }))).toBe('blocked'))
  it('пустой ответ', () => {
    expect(kind(() => extractText({}))).toBe('bad_response')
    expect(kind(() => extractText(ok('  ')))).toBe('bad_response')
  })
  it('JSON в обёртке ```json', () => expect(parseJsonText('```json\n{"x":1}\n```')).toEqual({ x: 1 }))
  it('не JSON', () => expect(kind(() => parseJsonText('Вот ваш ответ'))).toBe('bad_response'))
})

describe('ошибки Gemini', () => {
  const badKey = { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } }
  it('неверный ключ (настоящий формат ответа Google)', () => expect(mapGeminiError(400, badKey).kind).toBe('bad_key'))
  it('лимит', () => expect(mapGeminiError(429, { error: { status: 'RESOURCE_EXHAUSTED' } }).kind).toBe('quota'))
  it('доступ запрещён', () => expect(mapGeminiError(403, { error: { status: 'PERMISSION_DENIED' } }).kind).toBe('forbidden'))
  it('утёкший ключ', () => expect(mapGeminiError(403, { error: { message: 'Your API key was reported as leaked.' } }).kind).toBe('bad_key'))
  it('нет модели', () => expect(mapGeminiError(404, null).kind).toBe('model_not_found'))
  it('сервер', () => expect(mapGeminiError(503, null).kind).toBe('server'))
  it('регион', () => expect(mapGeminiError(400, { error: { message: 'User location is not supported for the API use.' } }).kind).toBe('forbidden'))
})

describe('запрос к Gemini', () => {
  const img = { base64: 'AAAA', mimeType: 'image/jpeg' }
  const json = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }))

  it('ключ уходит только в заголовке, не в адресе', async () => {
    let url = ''
    let headers: Record<string, string> = {}
    let sent: { generationConfig?: Record<string, unknown> } = {}
    const fetchFn: typeof fetch = (u, init) => {
      url = String(u)
      headers = init?.headers as Record<string, string>
      sent = JSON.parse(String(init?.body))
      return json(200, { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ isFood: true, items: [item] }) }] } }] })
    }
    const r = await gemini.recognize(img, 'гречка 200 г', { apiKey: 'SECRET-123', model: 'gemini-3.5-flash-lite', fetchFn })
    expect(r.items[0].name).toBe('Гречка отварная')
    expect(url).not.toContain('SECRET')
    expect(url).toContain('/models/gemini-3.5-flash-lite:generateContent')
    expect(headers['x-goog-api-key']).toBe('SECRET-123')
    expect(sent.generationConfig?.responseMimeType).toBe('application/json')
  })
  it('без ключа — понятная ошибка, запроса нет', async () => {
    let called = false
    const fetchFn: typeof fetch = () => ((called = true), json(200, {}))
    await expect(gemini.recognize(img, '', { apiKey: '', model: 'm', fetchFn })).rejects.toMatchObject({ kind: 'no_key' })
    expect(called).toBe(false)
  })
  it('неверный ключ', async () => {
    const fetchFn: typeof fetch = () => json(400, { error: { code: 400, message: 'API key not valid.', details: [{ reason: 'API_KEY_INVALID' }] } })
    await expect(gemini.check({ apiKey: 'x', model: 'm', fetchFn })).rejects.toMatchObject({ kind: 'bad_key' })
  })
  it('сеть недоступна', async () => {
    const fetchFn: typeof fetch = () => Promise.reject(new TypeError('Failed to fetch'))
    await expect(gemini.recognize(img, '', { apiKey: 'x', model: 'm', fetchFn })).rejects.toMatchObject({ kind: 'network' })
  })
  it('сообщения об ошибках не содержат ключ', async () => {
    const fetchFn: typeof fetch = () => json(400, { error: { message: 'API key not valid', details: [{ reason: 'API_KEY_INVALID' }] } })
    try {
      await gemini.check({ apiKey: 'SECRET-XYZ', model: 'm', fetchFn })
    } catch (e) {
      expect(String((e as Error).message)).not.toContain('SECRET')
    }
  })
  it('отмена пользователем', async () => {
    const ctrl = new AbortController()
    const fetchFn: typeof fetch = (_u, init) =>
      new Promise((_, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))
    const p = gemini.recognize(img, '', { apiKey: 'x', model: 'm', fetchFn, signal: ctrl.signal })
    ctrl.abort()
    await expect(p).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('распознавание текста', () => {
  const json = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }))
  it('текст уходит в запрос, ответ разбирается так же, как для фото', async () => {
    let sent: { contents: { parts: { text: string }[] }[]; systemInstruction: { parts: { text: string }[] }; generationConfig: Record<string, unknown> } | null = null
    const fetchFn: typeof fetch = (_u, init) => {
      sent = JSON.parse(String(init?.body))
      return json(200, {
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    isFood: true,
                    items: [{ name: 'Дабл Биг Тейсти', grams: 389, kcal100: 260, protein100: 13.5, fat100: 16.5, carbs100: 14.6, confidence: 'high' }],
                  }),
                },
              ],
            },
          },
        ],
      })
    }
    const r = await gemini.recognizeText('  дабл биг тейсти  ', { apiKey: 'K', model: 'm', fetchFn })
    expect(r.items[0]).toMatchObject({ name: 'Дабл Биг Тейсти', grams: 389, confidence: 'high' })
    expect(sent!.contents[0].parts[0].text).toBe('дабл биг тейсти')
    expect(sent!.systemInstruction.parts[0].text).toMatch(/официальн/)
    expect(sent!.generationConfig.responseMimeType).toBe('application/json')
    expect('tools' in sent!).toBe(false) // поиск Google на бесплатном тарифе недоступен — не включаем
  })
  it('пустой текст — без запроса', async () => {
    let called = false
    const fetchFn: typeof fetch = () => ((called = true), json(200, {}))
    await expect(gemini.recognizeText('   ', { apiKey: 'K', model: 'm', fetchFn })).rejects.toMatchObject({ kind: 'no_food' })
    expect(called).toBe(false)
  })
  it('«не еда»', async () => {
    const fetchFn: typeof fetch = () =>
      json(200, { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"isFood":false,"items":[]}' }] } }] })
    await expect(gemini.recognizeText('погода в Амстердаме', { apiKey: 'K', model: 'm', fetchFn })).rejects.toMatchObject({ kind: 'no_food' })
  })
})

describe('блюдо, диапазон порции, уточнение', () => {
  it('название блюда, вопрос и корректный диапазон', () => {
    const r = parseFoodJson({ isFood: true, dishName: ' Плов с курицей ', question: 'Сколько ложек масла?', items: [{ ...item, grams: 200, gramsMin: 150, gramsMax: 260 }] })
    expect(r.dishName).toBe('Плов с курицей')
    expect(r.question).toBe('Сколько ложек масла?')
    expect(r.items[0]).toMatchObject({ grams: 200, gramsMin: 150, gramsMax: 260 })
  })
  it('бессмысленный диапазон отбрасывается, а позиция остаётся', () => {
    const r = parseFoodJson({ isFood: true, items: [{ ...item, grams: 200, gramsMin: 250, gramsMax: 150 }, { ...item, grams: 200, gramsMin: 220, gramsMax: 300 }] })
    expect(r.items).toHaveLength(2)
    expect(r.items[0].gramsMin).toBeUndefined()
    expect(r.items[1].gramsMin).toBeUndefined() // оценка вне диапазона
  })
  it('клетчатка принимается, если правдоподобна', () => {
    const r = parseFoodJson({ isFood: true, items: [{ ...item, fiber100: 2.7 }, { ...item, fiber100: 400 }] })
    expect(r.items[0].per100.fiber).toBe(2.7)
    expect(r.items[1].per100.fiber).toBeUndefined()
  })
})
