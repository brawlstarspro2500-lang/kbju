import { describe, expect, it } from 'vitest'
import { forClaude, forOpenAI } from './schema'

const s = {
  type: 'object',
  properties: {
    score: { type: 'integer', minimum: 1, maximum: 100 },
    note: { type: 'string' },
    items: { type: 'array', items: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'string', enum: ['x', 'y'] } }, required: ['a'] } },
  },
  required: ['score', 'items'],
}

describe('схемы для провайдеров', () => {
  it('Claude: additionalProperties false везде, без min/max', () => {
    const c = forClaude(s) as { additionalProperties: boolean; properties: { score: Record<string, unknown>; items: { items: { additionalProperties: boolean } } } }
    expect(c.additionalProperties).toBe(false)
    expect(c.properties.items.items.additionalProperties).toBe(false)
    expect(c.properties.score).toEqual({ type: 'integer' })
  })
  it('OpenAI strict: всё обязательно, необязательное — nullable', () => {
    const o = forOpenAI(s) as { required: string[]; properties: { note: { type: unknown }; items: { items: { required: string[]; properties: { b: { type: unknown; enum: unknown[] } } } } } }
    expect(o.required).toEqual(['score', 'note', 'items'])
    expect(o.properties.note.type).toEqual(['string', 'null'])
    expect(o.properties.items.items.required).toEqual(['a', 'b'])
    expect(o.properties.items.items.properties.b.enum).toEqual(['x', 'y', null])
  })
})
