import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { AiError } from '../ai'
import { useAi } from '../ai/registry'
import { usePrefs } from '../settings/prefs'
import { entriesHash, scoreLabel } from '../ai/score'
import { db, setSetting, type Entry, type Profile } from '../db/db'
import { useSetting } from '../db/hooks'
import { MEAL_LABEL, sumWater } from '../db/repo'
import { macrosFor, sumEntries } from '../lib/food'
import { fmt } from '../lib/num'
import { dayLabel, todayStr } from '../lib/date'
import { effectiveTargets } from '../lib/targets'
import { useFeatures } from '../components/FeaturesSection'
import Sheet from '../components/Sheet'

/** Итоги дня: КБЖУ против нормы и оценка полезности 1–100 от ИИ. */
export default function DayScoreSheet({ date, entries, profile, onClose }: { date: string; entries: Entry[]; profile: Profile | null; onClose: () => void }) {
  const ai = useAi()
  const prefs = usePrefs()
  const key = ai.ready
  const features = useFeatures()
  const scores = useSetting('dayScores')
  const waterMl = useLiveQuery(async () => sumWater(await db.water.where('date').equals(date).toArray()), [date])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const totals = sumEntries(entries)
  const targets = profile ? effectiveTargets(profile) : null
  const tgt = prefs.showTargets ? targets : null
  const isToday = date === todayStr()
  const water = features?.water ? { waterMl: waterMl ?? 0, waterGoalMl: features.waterGoalMl } : {}
  const hash = entriesHash(entries.map((e) => ({ name: e.name, grams: e.grams })), features?.water ? String(Math.round((waterMl ?? 0) / 250)) : '')
  const cached = scores?.[date]
  const fresh = cached && cached.hash === hash ? cached : null

  async function rate() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const r = await ai.scoreDay(
        {
          date,
          isToday,
          goal: profile?.goal ?? null,
          targets: prefs.showTargets ? targets : null,
          totals,
          items: entries.map((e) => ({ meal: MEAL_LABEL[e.meal], name: e.name, grams: e.grams, kcal: macrosFor(e.per100, e.grams).kcal })),
          ...water,
        },
      )
      // Храним последние 60 оценок, чтобы не тратить лимит на повторные запросы.
      const next = { ...(scores ?? {}), [date]: { hash, ...r, at: Date.now() } }
      const keys = Object.keys(next).sort().slice(-60)
      await setSetting('dayScores', Object.fromEntries(keys.map((k) => [k, next[k]])))
    } catch (e) {
      setError(e instanceof AiError ? e.message : 'Не удалось получить оценку. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  const row = (label: string, eaten: number, target: number | undefined, unit: string) => (
    <div className="row" key={label}>
      <span className="row-label">{label}</span>
      <span className="row-value strong">
        {fmt(eaten)}
        {target ? ` из ${fmt(target)}` : ''} {unit}
      </span>
      {target ? <span className="row-unit muted">{fmt((eaten / target) * 100)}%</span> : null}
    </div>
  )

  return (
    <Sheet title={`Итоги · ${dayLabel(date)}`} onClose={onClose} closeLabel="Закрыть">
      <section className="section">
        <h2 className="section-title">КБЖУ за день</h2>
        <div className="group">
          {row('Калории', totals.kcal, tgt?.kcal, 'ккал')}
          {row('Белки', totals.protein, tgt?.protein, 'г')}
          {row('Жиры', totals.fat, tgt?.fat, 'г')}
          {row('Углеводы', totals.carbs, tgt?.carbs, 'г')}
          {row('Клетчатка', totals.fiber ?? 0, undefined, 'г')}
          {features?.water && row('Вода', waterMl ?? 0, features.waterGoalMl, 'мл')}
        </div>
      </section>

      {prefs.showScore && (
      <section className="section">
        <h2 className="section-title">Насколько полезно</h2>
        {entries.length === 0 ? (
          <p className="muted center pad">За этот день ещё нет записей.</p>
        ) : fresh ? (
          <div className="card score">
            <div className="score-top">
              <div className="score-num">{fresh.score}</div>
              <div>
                <div className="score-label">{scoreLabel(fresh.score)}</div>
                <div className="muted small">из 100{isToday ? ' · день ещё не закончился, оценка предварительная' : ''}</div>
              </div>
            </div>
            {fresh.summary && <p>{fresh.summary}</p>}
            {fresh.tips.length > 0 && (
              <ul className="tips">
                {fresh.tips.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            )}
            <p className="muted small">Оценка ИИ — ориентир, а не медицинская рекомендация.</p>
          </div>
        ) : (
          <div className="card">
            {cached && <p className="muted small">Записи изменились с прошлой оценки — оцените заново.</p>}
            <p className="muted">
              ИИ посмотрит, что вы ели, и оценит день от 1 до 100: качество продуктов, баланс КБЖУ, норму калорий
              {features?.water ? ' и воду' : ''}. Названия блюд и цифры дня отправляются в Google Gemini.
            </p>
            {!key && <p className="error-text">Нужен ИИ: Настройки → ИИ (Gemini — бесплатно).</p>}
            {error && <p className="error-text">{error}</p>}
            <button className="btn wide" onClick={rate} disabled={!key || busy}>
              {busy ? 'Оцениваем…' : 'Оценить день'}
            </button>
          </div>
        )}
        {fresh && (
          <button className="link small" onClick={rate} disabled={!key || busy}>
            {busy ? 'Оцениваем…' : 'Оценить заново'}
          </button>
        )}
      </section>
      )}
    </Sheet>
  )
}
