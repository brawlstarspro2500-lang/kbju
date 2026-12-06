import { tr } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { AiError, type AiResult } from '../ai'
import type { AssistantTools } from '../ai/assistant'
import { useAi } from '../ai/registry'
import type { ProviderId } from '../settings/prefs'
import { db, type MealType } from '../db/db'
import { getFeatures, MEAL_LABEL, mealByTime, sumWater } from '../db/repo'
import { macrosFor, searchFoods, sumEntries } from '../lib/food'
import { dishItem, foodItem } from '../lib/items'
import { searchOff } from '../lib/off'
import { addDays, todayStr } from '../lib/date'
import { effectiveTargets } from '../lib/targets'
import type { Profile } from '../db/db'
import ReviewSheet from './ReviewSheet'

export interface ChatMessage {
  id: number
  role: 'user' | 'assistant' | 'error'
  text: string
  proposal?: { result: AiResult; meal: MealType }
  added?: boolean
}

export interface ChatState {
  messages: ChatMessage[]
  /** История для ИИ — в формате провайдера, который её создал. */
  history: unknown[]
  provider?: ProviderId
}

export const EMPTY_CHAT: ChatState = { messages: [], history: [] }

const EXAMPLES = [tr("Сколько КБЖУ в банане?"), tr("Я съел дабл биг тейсти и колу 0,5 на обед"), tr("Сколько белка мне осталось сегодня?"), tr("Чем перекусить на 200 ккал?")]
const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack']
const r1 = (n: number) => Math.round(n * 10) / 10

/** Функции, которые помощник может вызывать. Всё читается из базы на телефоне. */
function makeTools(onPropose: (r: AiResult, meal: MealType) => void): AssistantTools {
  return {
    async searchMyFoods(query) {
      const [foods, dishes] = await Promise.all([db.foods.toArray(), db.dishes.toArray()])
      return searchFoods([...foods.map(foodItem), ...dishes.map(dishItem)], query)
        .slice(0, 5)
        .map((x) => ({ name: x.name, brand: x.brand, kind: x.kind === 'dish' ? tr("блюдо") : tr("продукт"), per100: { kcal: Math.round(x.kcal), protein: r1(x.protein), fat: r1(x.fat), carbs: r1(x.carbs) } }))
    },
    searchOpenFoodFacts: (query) => searchOff(query),
    async getDaySummary() {
      const today = todayStr()
      const [entries, profileRow, features, water] = await Promise.all([
        db.entries.where('date').equals(today).sortBy('createdAt'),
        db.settings.get('profile'),
        getFeatures(),
        db.water.where('date').equals(today).toArray(),
      ])
      const totals = sumEntries(entries)
      const profile = profileRow?.value as Profile | undefined
      const targets = profile ? effectiveTargets(profile) : null
      const round = (m: { kcal: number; protein: number; fat: number; carbs: number }) => ({ kcal: Math.round(m.kcal), protein: r1(m.protein), fat: r1(m.fat), carbs: r1(m.carbs) })
      return {
        date: today,
        entries: entries.map((e) => ({ meal: MEAL_LABEL[e.meal], name: e.name, grams: e.grams, ...round(macrosFor(e.per100, e.grams)) })),
        eaten: round(totals),
        target: targets,
        left: targets ? round({ kcal: targets.kcal - totals.kcal, protein: targets.protein - totals.protein, fat: targets.fat - totals.fat, carbs: targets.carbs - totals.carbs }) : null,
        goal: profile?.goal ?? null,
        ...(features.water ? { water_ml: sumWater(water), water_goal_ml: features.waterGoalMl } : {}),
      }
    },
    async getWeekSummary() {
      const today = todayStr()
      const from = addDays(today, -6)
      const entries = await db.entries.where('date').between(from, today, true, true).toArray()
      const byDay: Record<string, { meal: string; name: string; grams: number }[]> = {}
      for (const e of entries) (byDay[e.date] ??= []).push({ meal: MEAL_LABEL[e.meal], name: e.name, grams: e.grams })
      return byDay
    },
    proposeEntries(result, meal) {
      onPropose(result, MEALS.includes(meal as MealType) ? (meal as MealType) : mealByTime())
    },
  }
}

export default function AssistantScreen({ chat, setChat, onBack }: { chat: ChatState; setChat: (f: (c: ChatState) => ChatState) => void; onBack?: () => void }) {
  const ai = useAi()
  const key = ai.ready
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [review, setReview] = useState<number | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const idRef = useRef(Date.now())

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [chat.messages.length, busy])

  async function send(raw: string) {
    const msg = raw.trim()
    if (!msg || busy) return
    setText('')
    setBusy(true)
    const userMsg: ChatMessage = { id: idRef.current++, role: 'user', text: msg }
    setChat((c) => ({ ...c, messages: [...c.messages, userMsg] }))
    let proposal: ChatMessage['proposal']
    try {
      // История другого провайдера несовместима — начинаем разговор с ИИ заново (сообщения на экране остаются).
      const history = chat.provider === ai.id ? chat.history : []
      const turn = await ai.assistant(history, msg, makeTools((result, meal) => (proposal = { result, meal })))
      setChat((c) => ({ history: turn.history, provider: ai.id, messages: [...c.messages, { id: idRef.current++, role: 'assistant', text: turn.reply, proposal }] }))
    } catch (e) {
      const text = e instanceof AiError ? e.message : tr("Что-то пошло не так. Попробуйте ещё раз.")
      setChat((c) => ({ ...c, messages: [...c.messages, { id: idRef.current++, role: 'error', text }] }))
    } finally {
      setBusy(false)
    }
  }

  const reviewMsg = chat.messages.find((m) => m.id === review)

  return (
    <div className="assistant">
      {onBack && (
        <button className="link back" onClick={onBack}>
          {tr("‹ Назад")}
        </button>
      )}
      <header className="large-title with-action">
        {tr("Помощник")}
        {chat.messages.length > 0 && (
          <button className="link small" onClick={() => setChat(() => EMPTY_CHAT)} disabled={busy}>
            {tr("Очистить")}
          </button>
        )}
      </header>

      {!key ? (
        <div className="card notice warn">
          {tr("Помощнику нужен ИИ:")} <b>{tr("Настройки → ИИ")}</b> {tr("(Gemini — бесплатно) или «Демо».")}
        </div>
      ) : (
        <p className="muted small assistant-note">
          {ai.info.title}{ai.id === 'demo' ? '' : ` · ${ai.model}`}.{' '}
          {tr('Ищет в ваших продуктах и в Open Food Facts, иначе оценивает сам. Сообщения отправляются выбранному ИИ; дневник — только если разрешено в Настройках. История чата не сохраняется. Один вопрос — 1–4 запроса к ИИ.')}
        </p>
      )}

      {chat.messages.length === 0 && (
        <div className="chips">
          {EXAMPLES.map((ex) => (
            <button key={ex} className="chip" onClick={() => send(ex)} disabled={!key || busy}>
              {ex}
            </button>
          ))}
        </div>
      )}

      <div className="chat">
        {chat.messages.map((m) => (
          <div key={m.id} className={'bubble ' + m.role}>
            <div className="bubble-text">{m.text}</div>
            {m.proposal && (
              <button className="btn small bubble-btn" disabled={m.added} onClick={() => setReview(m.id)}>
                {m.added ? tr("Добавлено ✓") : tr('Проверить и добавить ({n}) · {meal}', { n: m.proposal.result.items.length, meal: MEAL_LABEL[m.proposal.meal] })}
              </button>
            )}
          </div>
        ))}
        {busy && <div className="bubble assistant typing">{tr("Думаю…")}</div>}
        <div ref={endRef} />
      </div>

      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault()
          void send(text)
        }}
      >
        <textarea
          rows={1}
          value={text}
          placeholder={key ? tr("Сообщение помощнику") : tr("Нужен ИИ — см. Настройки")}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void send(text)
            }
          }}
          disabled={!key || busy}
          maxLength={2000}
        />
        <button className="btn send" type="submit" disabled={!key || busy || !text.trim()} aria-label={tr("Отправить")}>
          ↑
        </button>
      </form>

      {reviewMsg?.proposal && (
        <ReviewSheet
          date={todayStr()}
          meal={reviewMsg.proposal.meal}
          result={reviewMsg.proposal.result}
          onClose={() => setReview(null)}
          onDone={() => {
            setChat((c) => ({ ...c, messages: c.messages.map((m) => (m.id === reviewMsg.id ? { ...m, added: true } : m)) }))
            setReview(null)
          }}
        />
      )}
    </div>
  )
}
