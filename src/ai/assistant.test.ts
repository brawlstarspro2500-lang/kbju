import { describe, expect, it, vi } from 'vitest'
import { askAssistant, assistantSystem, replyText, toolDefs, trimHistory, type AssistantTools, type GeminiContent } from './assistant'

type Body = { contents: GeminiContent[]; toolConfig: { functionCallingConfig: { mode: string } } }

function fakeGemini(replies: Record<string, unknown>[][]) {
  const bodies: Body[] = []
  let i = 0
  const fetchFn: typeof fetch = (_u, init) => {
    bodies.push(JSON.parse(String(init?.body)))
    const parts = replies[Math.min(i++, replies.length - 1)]
    return Promise.resolve(new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { role: 'model', parts } }] })))
  }
  return { fetchFn, bodies }
}

function tools(over: Partial<AssistantTools> = {}): AssistantTools & { proposed: unknown[] } {
  const proposed: unknown[] = []
  return {
    proposed,
    searchMyFoods: vi.fn(async () => []),
    searchOpenFoodFacts: vi.fn(async () => ({ results: [{ name: 'Гречка', per100: { kcal: 335, protein: 12.6, fat: 3.3, carbs: 60.7 } }] })),
    getDaySummary: vi.fn(async () => ({ eaten: { kcal: 500 } })),
    getWeekSummary: vi.fn(async () => []),
    proposeEntries: (r, meal) => proposed.push({ r, meal }),
    ...over,
  }
}

const opts = (fetchFn: typeof fetch) => ({ apiKey: 'K', model: 'm', fetchFn })

describe('ИИ-помощник', () => {
  it('простой ответ без функций', async () => {
    const g = fakeGemini([[{ text: 'В 100 г гречки **около 340 ккал**.' }]])
    const r = await askAssistant([], 'сколько ккал в гречке', tools(), opts(g.fetchFn))
    expect(r.reply).toBe('В 100 г гречки около 340 ккал.')
    expect(r.requests).toBe(1)
  })

  it('поиск → ответ; ответ модели с подписью мысли возвращается в историю как есть', async () => {
    const g = fakeGemini([
      [{ functionCall: { name: 'search_open_food_facts', args: { query: 'гречка' }, id: 'c1' }, thoughtSignature: 'SIG-1' }],
      [{ text: 'По данным Open Food Facts — 335 ккал на 100 г.' }],
    ])
    const t = tools()
    const r = await askAssistant([], 'гречка мистраль кбжу', t, opts(g.fetchFn))
    expect(t.searchOpenFoodFacts).toHaveBeenCalledWith('гречка')
    expect(r.reply).toMatch(/335/)
    const second = g.bodies[1].contents
    expect(second[1]).toEqual({ role: 'model', parts: [{ functionCall: { name: 'search_open_food_facts', args: { query: 'гречка' }, id: 'c1' }, thoughtSignature: 'SIG-1' }] })
    expect(second[2].parts[0]).toMatchObject({ functionResponse: { name: 'search_open_food_facts', id: 'c1', response: { results: expect.any(Array) } } })
  })

  it('несколько вызовов сразу — все ответы в одном сообщении', async () => {
    const g = fakeGemini([
      [{ functionCall: { name: 'search_my_foods', args: { query: 'суп' } } }, { functionCall: { name: 'get_day_summary', args: {} } }],
      [{ text: 'Ок' }],
    ])
    await askAssistant([], 'суп и что осталось', tools(), opts(g.fetchFn))
    const resp = g.bodies[1].contents[2]
    expect(resp.role).toBe('user')
    expect(resp.parts.map((p) => (p.functionResponse as { name: string }).name)).toEqual(['search_my_foods', 'get_day_summary'])
    expect((resp.parts[0].functionResponse as { response: unknown }).response).toEqual({ results: [] })
  })

  it('propose_entries ничего не сохраняет, а показывает предложение', async () => {
    const item = { name: 'Дабл Биг Тейсти', grams: 389, kcal100: 260, protein100: 13.5, fat100: 16.5, carbs100: 14.6, source: 'ai', confidence: 'high' }
    const g = fakeGemini([[{ functionCall: { name: 'propose_entries', args: { meal: 'lunch', items: [item, { ...item, kcal100: 9000 }] } } }], [{ text: 'Проверьте и добавьте.' }]])
    const t = tools()
    const r = await askAssistant([], 'я съел дабл биг тейсти на обед', t, opts(g.fetchFn))
    expect(t.proposed).toHaveLength(1)
    const p = t.proposed[0] as { r: { items: { name: string; source: string }[]; dropped: number }; meal: string }
    expect(p.meal).toBe('lunch')
    expect(p.r.items[0]).toMatchObject({ name: 'Дабл Биг Тейсти', source: 'ai' })
    expect(p.r.dropped).toBe(1)
    expect((g.bodies[1].contents[2].parts[0].functionResponse as { response: unknown }).response).toEqual({ shown_to_user: true, items: 1, dropped_as_implausible: 1 })
    expect(r.reply).toBe('Проверьте и добавьте.')
  })

  it('не больше 3 кругов функций, на последнем функции запрещены', async () => {
    const loop = [{ functionCall: { name: 'search_my_foods', args: { query: 'x' } } }]
    const g = fakeGemini([loop, loop, loop, [{ text: 'Не нашёл точных данных.' }]])
    const r = await askAssistant([], 'x', tools(), opts(g.fetchFn))
    expect(r.requests).toBe(4)
    expect(g.bodies.map((b) => b.toolConfig.functionCallingConfig.mode)).toEqual(['AUTO', 'AUTO', 'AUTO', 'NONE'])
    expect(r.reply).toMatch(/Не нашёл/)
  })

  it('ошибка поиска не роняет помощника', async () => {
    const g = fakeGemini([[{ functionCall: { name: 'search_open_food_facts', args: { query: 'x' } } }], [{ text: 'Поиск не удался, оцениваю сам.' }]])
    const t = tools({ searchOpenFoodFacts: async () => ({ error: 'Open Food Facts не ответил' }) })
    const r = await askAssistant([], 'x', t, opts(g.fetchFn))
    expect((g.bodies[1].contents[2].parts[0].functionResponse as { response: unknown }).response).toEqual({ error: 'Open Food Facts не ответил' })
    expect(r.reply).toMatch(/оцениваю/)
  })

  it('история обрезается по сообщениям пользователя', () => {
    const h: GeminiContent[] = []
    for (let i = 0; i < 10; i++) {
      h.push({ role: 'user', parts: [{ text: 'q' + i }] })
      h.push({ role: 'model', parts: [{ text: 'a' + i }] })
    }
    const t = trimHistory(h, 3)
    expect(t[0]).toEqual({ role: 'user', parts: [{ text: 'q7' }] })
    expect(t).toHaveLength(6)
  })

  it('текст ответа без «мыслей» и разметки', () => {
    expect(replyText({ role: 'model', parts: [{ text: 'думаю', thought: true }, { text: '## Итог\n**200** ккал' }] })).toBe('Итог\n200 ккал')
  })
})

describe('доступ к дневнику', () => {
  it('без разрешения функции дневника не объявляются вовсе', () => {
    expect(toolDefs(false).map((t) => t.name)).toEqual(['search_my_foods', 'search_open_food_facts', 'propose_entries'])
    expect(toolDefs(true).map((t) => t.name)).toContain('get_week_summary')
    expect(assistantSystem(false)).toMatch(/нет/)
  })
  it('Gemini получает только разрешённые функции', async () => {
    const g = fakeGemini([[{ text: 'ok' }]])
    await askAssistant([], 'x', tools(), opts(g.fetchFn), { diaryAccess: false })
    const names = (g.bodies[0] as unknown as { tools: { functionDeclarations: { name: string }[] }[] }).tools[0].functionDeclarations.map((d) => d.name)
    expect(names).not.toContain('get_day_summary')
  })
})

describe('обрезка истории для Claude/OpenAI', () => {
  it('режет только перед текстом пользователя — ответ функции не остаётся без вызова', async () => {
    const { trimAtUserText } = await import('./assistant')
    type M = { role: string; content: unknown }
    const h: M[] = []
    for (let i = 0; i < 8; i++) {
      h.push({ role: 'user', content: 'q' + i })
      h.push({ role: 'assistant', content: [{ type: 'tool_use', id: 't' + i }] })
      h.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: 't' + i }] })
      h.push({ role: 'assistant', content: 'a' + i })
    }
    const t = trimAtUserText(h, (m) => m.role === 'user' && typeof m.content === 'string', 3)
    expect(t[0]).toEqual({ role: 'user', content: 'q5' })
    expect(t).toHaveLength(12)
  })
})
