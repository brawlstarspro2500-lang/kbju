// Общие правила для всех провайдеров ИИ: повтор при временных сбоях и ограничение частоты запросов.
import { tr } from '../i18n'
import { AiError } from './types'

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      rej(new DOMException('aborted', 'AbortError'))
    })
  })

export interface RetryOptions {
  retries?: number
  baseDelayMs?: number
  /** Самое долгое ожидание по заголовку Retry-After (дальше — сразу ошибка «лимит»). */
  maxRetryAfterMs?: number
}

/**
 * fetch с повтором ТОЛЬКО при временных сбоях: нет сети, 429, 500–599.
 * 400/401/403/404 не повторяются никогда — это ошибки ключа или запроса.
 */
export async function fetchWithRetry(fetchFn: typeof fetch, url: string, init: RequestInit, opt: RetryOptions = {}): Promise<Response> {
  const retries = opt.retries ?? 2
  const base = opt.baseDelayMs ?? 700
  const maxRA = opt.maxRetryAfterMs ?? 8000
  let attempt = 0
  for (;;) {
    try {
      const res = await fetchFn(url, init)
      const temporary = res.status === 429 || res.status >= 500
      if (!temporary || attempt >= retries) return res
      const ra = Number(res.headers.get('retry-after'))
      const wait = Number.isFinite(ra) && ra > 0 ? ra * 1000 : base * 2 ** attempt
      if (wait > maxRA) return res
      await sleep(wait, init.signal ?? undefined)
    } catch (e) {
      if ((e as Error).name === 'AbortError' || init.signal?.aborted || attempt >= retries) throw e
      await sleep(base * 2 ** attempt, init.signal ?? undefined)
    }
    attempt++
  }
}

/** Ограничитель частоты: не больше N запросов в минуту на всё приложение (бережём бесплатные лимиты). */
export class RateLimiter {
  private stamps: number[] = []
  constructor(
    private perMinute = 15,
    private now: () => number = () => Date.now(),
  ) {}
  /** Бросает понятную ошибку, если лимит в этой минуте исчерпан. */
  take() {
    const t = this.now()
    this.stamps = this.stamps.filter((s) => t - s < 60_000)
    if (this.stamps.length >= this.perMinute)
      throw new AiError('quota', tr("Слишком много запросов к ИИ подряд. Подождите минуту — это защищает ваш бесплатный лимит."))
    this.stamps.push(t)
  }
}

export const aiLimiter = new RateLimiter()

/** Быстрый хэш строки (FNV-1a) — для ключей кэша. */
export function hashStr(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36) + s.length.toString(36)
}
