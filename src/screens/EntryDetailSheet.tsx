import { tr } from '../i18n'
import { useState } from 'react'
import type { Entry } from '../db/db'
import { db } from '../db/db'
import { MEAL_LABEL, addEntry, createFood, deleteEntry, mealByTime, updateEntry } from '../db/repo'
import { macrosFor } from '../lib/food'
import { fmt } from '../lib/num'
import { dayLabel, todayStr } from '../lib/date'
import { useUnits } from '../settings/units'
import { haptic } from '../design/haptics'
import Sheet from '../components/Sheet'
import PortionSheet from './PortionSheet'

/** Подробности записи: фото, ингредиенты, КБЖУ; изменить, повторить, сохранить как продукт, удалить. */
export default function EntryDetailSheet({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const u = useUnits()
  const [edit, setEdit] = useState(false)
  const [again, setAgain] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [savedAsFood, setSavedAsFood] = useState(false)
  const m = macrosFor(entry.per100, entry.grams)
  const pre = entry.approx ? '≈ ' : ''

  const rows: [string, string][] = [
    [tr("Энергия"), pre + u.energy(m.kcal)],
    [tr('Белки'), `${pre}${fmt(m.protein, 1)} ${tr('г')}`],
    [tr('Жиры'), `${pre}${fmt(m.fat, 1)} ${tr('г')}`],
    [tr('Углеводы'), `${pre}${fmt(m.carbs, 1)} ${tr('г')}`],
    [tr("Клетчатка"), entry.per100.fiber !== undefined ? `${pre}${fmt(m.fiber ?? 0, 1)} ${tr('г')}` : '—'],
  ]

  return (
    <Sheet title={tr("Запись")} onClose={onClose} closeLabel={tr("Закрыть")}>
      {entry.photo && (
        <div className="detail-photo">
          <img src={entry.photo} alt={entry.name} />
        </div>
      )}
      <div className="detail-head">
        <h2>{entry.name}</h2>
        <div className="muted">
          {dayLabel(entry.date)} · {MEAL_LABEL[entry.meal]} · {u.mass(entry.grams)}
        </div>
        <div className="detail-badges">
          {entry.approx && <span className="badge">{tr("≈ оценка ИИ, не точное измерение")}</span>}
          {entry.demo && <span className="badge demo">{tr("ДЕМО")}</span>}
        </div>
      </div>

      <div className="group">
        {rows.map(([k, v]) => (
          <div className="row" key={k}>
            <span className="row-label">{k}</span>
            <span className="row-value strong">{v}</span>
          </div>
        ))}
      </div>
      <p className="muted small center">{tr('На 100 г')}: {u.energy(entry.per100.kcal)} {tr("· Б")} {fmt(entry.per100.protein, 1)} {tr("· Ж")} {fmt(entry.per100.fat, 1)} {tr("· У")} {fmt(entry.per100.carbs, 1)}</p>

      {entry.ingredients && entry.ingredients.length > 0 && (
        <section className="section">
          <h2 className="section-title">{tr("Ингредиенты")}</h2>
          <div className="group">
            {entry.ingredients.map((i, k) => (
              <div className="row" key={k}>
                <span className="row-label">{i.name}</span>
                <span className="row-value">{u.mass(i.grams)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {msg && <p className="ok-text">{msg}</p>}
      <div className="actions detail-actions">
        <button className="btn wide" onClick={() => setEdit(true)}>
          {tr("Изменить вес или приём пищи")}
        </button>
        <button className="btn wide secondary" onClick={() => setAgain(true)}>
          {tr("+ Добавить ещё раз сегодня")}
        </button>
        <button
          className="btn wide secondary"
          disabled={savedAsFood}
          onClick={async () => {
            if (savedAsFood) return
            setSavedAsFood(true)
            await createFood({ name: entry.name, ...entry.per100, source: entry.approx ? 'ai' : 'user' })
            haptic('success')
            setMsg(tr("Сохранено в «Мои продукты» — теперь его можно найти поиском и добавить в избранное."))
          }}
        >
          {tr("☆ Сохранить как мой продукт")}
        </button>
        {entry.photo && (
          <button
            className="btn wide danger-plain"
            onClick={async () => {
              await db.entries.update(entry.id, { photo: undefined })
              onClose()
            }}
          >
            {tr("Удалить фото записи")}
          </button>
        )}
        <button
          className="btn wide danger-plain"
          onClick={async () => {
            if (!confirm(tr('Удалить «{n}» из дневника?', { n: entry.name }))) return
            await deleteEntry(entry.id)
            onClose()
          }}
        >
          {tr("Удалить запись")}
        </button>
      </div>

      {edit && (
        <PortionSheet
          title={tr("Изменить")}
          name={entry.name}
          per100={entry.per100}
          initialGrams={entry.grams}
          meal={entry.meal}
          approx={entry.approx}
          saveLabel={tr("Сохранить")}
          onClose={() => setEdit(false)}
          onSave={async (grams, meal) => {
            await updateEntry(entry.id, { grams, meal })
            onClose()
          }}
        />
      )}
      {again && (
        <PortionSheet
          title={tr("Добавить ещё раз")}
          name={entry.name}
          per100={entry.per100}
          initialGrams={entry.grams}
          meal={mealByTime()}
          approx={entry.approx}
          onClose={() => setAgain(false)}
          onSave={async (grams, meal) => {
            await addEntry({ date: todayStr(), meal, name: entry.name, grams, per100: entry.per100, foodId: entry.foodId, dishId: entry.dishId, approx: entry.approx, ingredients: entry.ingredients, demo: entry.demo })
            haptic('success')
            setMsg(tr("Добавлено в сегодняшний дневник."))
          }}
        />
      )}
    </Sheet>
  )
}
