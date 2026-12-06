// Выбор провайдера ИИ и общие правила: ключ, модель, ограничение частоты, кэш.
import { tr } from '../i18n'
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, setSetting } from '../db/db'
import { getApiKey } from '../lib/secret'
import { usePrefs, type ProviderId } from '../settings/prefs'
import type { AssistantTools, AssistantTurn } from './assistant'
import { claude } from './claude'
import { demoProvider } from './demo'
import { gemini } from './gemini'
import { aiLimiter, hashStr } from './http'
import { openai } from './openai'
import type { DayScoreInput, DayScoreResult } from './score'
import type { AiImage, AiProvider, AiResult } from './types'

export interface ProviderInfo {
  provider: AiProvider
  title: string
  free: boolean
  /** Где взять ключ. */
  keyUrl?: string
  note: string
}

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  gemini: {
    provider: gemini,
    title: 'Google Gemini',
    free: true,
    keyUrl: 'aistudio.google.com',
    note: tr("Бесплатный тариф. Не подключайте оплату (billing) — тогда списать ничего не могут."),
  },
  claude: {
    provider: claude,
    title: 'Anthropic Claude',
    free: false,
    keyUrl: 'platform.claude.com',
    note: tr("Платно, по количеству запросов. Обязательно поставьте маленький лимит трат в Claude Console."),
  },
  openai: {
    provider: openai,
    title: 'OpenAI',
    free: false,
    keyUrl: 'platform.openai.com',
    note: tr("Платно, по количеству запросов. Обязательно поставьте маленький лимит трат в настройках OpenAI."),
  },
  demo: {
    provider: demoProvider,
    title: tr("Демо (без ИИ)"),
    free: true,
    note: tr("Пример работы без ключа и интернета. Все цифры выдуманы и помечены «ДЕМО»."),
  },
}

/** Модель провайдера: своя (из Настроек) или по умолчанию. */
export function useModel(id: ProviderId): string {
  return useModelState(id).model
}

/** Модель + признак, что настройки уже прочитаны (до этого запросы не отправляем). */
export function useModelState(id: ProviderId): { model: string; loaded: boolean } {
  const models = useLiveQuery(async () => (await db.settings.get('aiModels'))?.value as Record<string, string> | undefined ?? null, [])
  const legacy = useLiveQuery(async () => (await db.settings.get('aiModel'))?.value as string | undefined ?? null, [])
  const loaded = models !== undefined && legacy !== undefined
  const m = models?.[id] ?? (id === 'gemini' ? legacy : undefined)
  return { model: (m || PROVIDERS[id].provider.defaultModel).trim(), loaded }
}

export async function setModel(id: ProviderId, model: string) {
  const cur = ((await db.settings.get('aiModels'))?.value as Record<string, string> | undefined) ?? {}
  await setSetting('aiModels', { ...cur, [id]: model.trim() || PROVIDERS[id].provider.defaultModel })
}

export function useKey(id: ProviderId): string {
  const [key, setKey] = useState(() => getApiKey(id))
  useEffect(() => {
    setKey(getApiKey(id))
    const on = () => setKey(getApiKey(id))
    window.addEventListener('kbju-key-changed', on)
    return () => window.removeEventListener('kbju-key-changed', on)
  }, [id])
  return key
}

// ---------- Кэш ответов (IndexedDB) ----------
const TTL = 30 * 864e5
const MAX = 300

async function cached<T>(key: string, run: () => Promise<T>): Promise<T> {
  try {
    const hit = await db.aicache.get(key)
    if (hit && Date.now() - hit.at < TTL) return hit.value as T
  } catch {
    /* кэш недоступен — просто спрашиваем */
  }
  const value = await run()
  try {
    await db.aicache.put({ key, at: Date.now(), value })
    const n = await db.aicache.count()
    if (n > MAX) {
      const old = await db.aicache.orderBy('at').limit(n - MAX).primaryKeys()
      await db.aicache.bulkDelete(old)
    }
  } catch {
    /* не страшно */
  }
  return value
}

/** Всё, что нужно экранам: выбранный провайдер, готовность и вызовы с общими правилами. */
export function useAi() {
  const prefs = usePrefs()
  const id = prefs.aiProvider
  const info = PROVIDERS[id]
  const key = useKey(id)
  const { model, loaded } = useModelState(id)
  const ready = id === 'demo' || (!!key && loaded)
  const opts = (signal?: AbortSignal) => ({ apiKey: id === 'demo' ? 'demo' : getApiKey(id), model, signal })
  // ИИ отвечает на языке интерфейса (ключи JSON не меняются).
  const hint = prefs.lang === 'en' ? '\n(Write name, dishName, comment and question in English.)' : ''
  const limit = () => {
    if (id !== 'demo') aiLimiter.take()
  }

  return {
    id,
    info,
    model,
    ready,
    lang: prefs.lang,
    /** Разрешено ли отправлять фото этому провайдеру (спрашиваем один раз). */
    photoConsent: id === 'demo' || prefs.photoConsent[id] === true,
    async recognize(image: AiImage, caption: string, signal?: AbortSignal): Promise<AiResult> {
      const k = `photo|${id}|${model}|${prefs.lang}|${hashStr(image.base64)}|${hashStr(caption.trim())}`
      return cached(k, async () => {
        limit()
        return info.provider.recognize(image, caption + hint, opts(signal))
      })
    },
    async recognizeText(text: string, signal?: AbortSignal): Promise<AiResult> {
      const k = `text|${id}|${model}|${prefs.lang}|${hashStr(text.trim().toLowerCase())}`
      return cached(k, async () => {
        limit()
        return info.provider.recognizeText(text + hint, opts(signal))
      })
    },
    async scoreDay(input: DayScoreInput, signal?: AbortSignal): Promise<DayScoreResult> {
      limit()
      return info.provider.scoreDay({ ...input, lang: prefs.lang }, opts(signal))
    },
    async check(): Promise<void> {
      return info.provider.check(opts())
    },
    async assistant(history: unknown[], text: string, tools: AssistantTools, signal?: AbortSignal): Promise<AssistantTurn> {
      limit()
      return info.provider.assistantTurn(history, text, tools, opts(signal), { diaryAccess: prefs.diaryAccess, lang: prefs.lang })
    },
  }
}
