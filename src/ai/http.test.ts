import { describe, expect, it } from 'vitest'
import { RateLimiter, fetchWithRetry, hashStr } from './http'

const resp = (status: number, headers: Record<string, string> = {}) => new Response('{}', { status, headers })

describe('повторы запросов', () => {
  it('503 → повтор → успех', async () => {
    const seq = [503, 200]
    let n = 0
    const f: typeof fetch = () => Promise.resolve(resp(seq[n++]))
    const r = await fetchWithRetry(f, 'u', {}, { baseDelayMs: 1 })
    expect(r.status).toBe(200)
    expect(n).toBe(2)
  })
  it('400/401/403 не повторяются', async () => {
    for (const code of [400, 401, 403, 404]) {
      let n = 0
      const f: typeof fetch = () => (n++, Promise.resolve(resp(code)))
      expect((await fetchWithRetry(f, 'u', {}, { baseDelayMs: 1 })).status).toBe(code)
      expect(n).toBe(1)
    }
  })
  it('сеть: два повтора, потом ошибка', async () => {
    let n = 0
    const f: typeof fetch = () => (n++, Promise.reject(new TypeError('Failed to fetch')))
    await expect(fetchWithRetry(f, 'u', {}, { baseDelayMs: 1 })).rejects.toThrow('Failed to fetch')
    expect(n).toBe(3)
  })
  it('429 с долгим Retry-After — сразу отдаём ответ, не ждём минуту', async () => {
    let n = 0
    const f: typeof fetch = () => (n++, Promise.resolve(resp(429, { 'retry-after': '60' })))
    expect((await fetchWithRetry(f, 'u', {}, { baseDelayMs: 1 })).status).toBe(429)
    expect(n).toBe(1)
  })
  it('отмена не повторяется', async () => {
    let n = 0
    const f: typeof fetch = () => (n++, Promise.reject(new DOMException('aborted', 'AbortError')))
    await expect(fetchWithRetry(f, 'u', {}, { baseDelayMs: 1 })).rejects.toThrow()
    expect(n).toBe(1)
  })
})

describe('ограничитель частоты', () => {
  it('не больше N в минуту, потом снова можно', () => {
    let t = 0
    const l = new RateLimiter(3, () => t)
    l.take()
    l.take()
    l.take()
    expect(() => l.take()).toThrow(/Подождите минуту/)
    t = 61_000
    expect(() => l.take()).not.toThrow()
  })
})

describe('хэш', () => {
  it('одинаковое → одинаково, разное → разное', () => {
    expect(hashStr('abc')).toBe(hashStr('abc'))
    expect(hashStr('abc')).not.toBe(hashStr('abd'))
  })
})
