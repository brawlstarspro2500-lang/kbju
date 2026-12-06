import { tr } from '../i18n'
import { useState } from 'react'
import MonthCalendar from '../components/MonthCalendar'
import ProductsScreen from './ProductsScreen'
import { Segmented } from '../components/ui'
import { usePrefs } from '../settings/prefs'
import { useUnits } from '../settings/units'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Entry, type MealType } from '../db/db'
import { useSetting } from '../db/hooks'
import { MEALS, copyMeal } from '../db/repo'
import { macrosFor, sumEntries } from '../lib/food'
import { addDays, dayLabel, todayStr } from '../lib/date'
import { fmt } from '../lib/num'
import AddFoodSheet from './AddFoodSheet'
import EntryDetailSheet from './EntryDetailSheet'

export default function DiaryScreen({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const prefs = usePrefs()
  const u = useUnits()
  const [view, setView] = useState<'log' | 'products'>('log')
  const profile = useSetting('profile')
  const [copying, setCopying] = useState(false)
  const [calendar, setCalendar] = useState(false)
  const prevDate = addDays(date, -1)
  const entries = useLiveQuery(() => db.entries.where('date').equals(date).sortBy('createdAt'), [date])
  const prevMeals = useLiveQuery(async () => {
    const list = await db.entries.where('date').equals(prevDate).toArray()
    return new Set(list.map((e) => e.meal))
  }, [prevDate])
  const [adding, setAdding] = useState<MealType | null>(null)
  const [editing, setEditing] = useState<Entry | null>(null)

  if (profile === undefined || entries === undefined) return null

  const today = todayStr()
  const eaten = sumEntries(entries)

  return (
    <>
      <header className="day-nav">
        <button className="nav-arrow" onClick={() => setDate(addDays(date, -1))} aria-label={tr("Предыдущий день")}>
          ‹
        </button>
        <div className="day-title">
          <button className="day-label as-link" onClick={() => setCalendar(true)} aria-label={tr("Открыть календарь")}>
            {dayLabel(date, today)} ▾
          </button>
          {date !== today && (
            <button className="link small" onClick={() => setDate(today)}>
              {tr("к сегодня")}
            </button>
          )}
        </div>
        <button className="nav-arrow" onClick={() => setDate(addDays(date, 1))} aria-label={tr("Следующий день")}>
          ›
        </button>
      </header>

      <div className="row flat">
        <Segmented<'log' | 'products'>
          value={view}
          onChange={setView}
          options={[
            { value: 'log', label: tr("Записи") },
            { value: 'products', label: tr("Мои продукты") },
          ]}
        />
      </div>
      {view === 'products' && <ProductsScreen embedded />}
      {view === 'log' && (
        <div className="day-chip muted">
          {`${prefs.hideCalories ? '' : u.energy(eaten.kcal) + ' · '}${tr('Б')} ${fmt(eaten.protein)} · ${tr('Ж')} ${fmt(eaten.fat)} · ${tr('У')} ${fmt(eaten.carbs)} ${tr('г')}`}
        </div>
      )}

      {view === 'log' && MEALS.map((meal) => {
        const items = entries.filter((e) => e.meal === meal.id)
        const total = sumEntries(items)
        const canRepeat = items.length === 0 && prevMeals?.has(meal.id)
        return (
          <section className="section meal" key={meal.id}>
            <div className="meal-head">
              <h2>{meal.label}</h2>
              <span className="muted">{items.length > 0 && !prefs.hideCalories ? u.energy(total.kcal) : ''}</span>
            </div>
            {items.length > 0 && (
              <div className="meal-macros">
                {tr("Б")} {fmt(total.protein)} {tr("г · Ж")} {fmt(total.fat)} {tr("г · У")} {fmt(total.carbs)} {tr("г")}
              </div>
            )}
            <div className="group">
              {items.map((e) => {
                const m = macrosFor(e.per100, e.grams)
                return (
                  <button key={e.id} className="row item entry" onClick={() => setEditing(e)}>
                    <span className="item-main">
                      <span className="item-name">
                        {e.name}
                        {e.approx && <span className="badge">≈</span>}
                        {e.demo && <span className="badge demo">{tr("ДЕМО")}</span>}
                      </span>
                      <span className="item-sub">
                        {u.mass(e.grams)} {tr("· Б")} {fmt(m.protein, 1)} {tr("· Ж")} {fmt(m.fat, 1)} {tr("· У")} {fmt(m.carbs, 1)}{m.fiber ? ` · ${tr("К")} ${fmt(m.fiber, 1)}` : ""}
                      </span>
                    </span>
                    {!prefs.hideCalories && <span className="entry-kcal">{u.energyNum(m.kcal)}</span>}
                  </button>
                )
              })}
              <div className="row meal-actions">
                <button className="link add" onClick={() => setAdding(meal.id)}>
                  {tr("+ Добавить")}
                </button>
                {canRepeat && (
                  <button
                    className="link"
                    disabled={copying}
                    onClick={async () => {
                      if (copying) return
                      setCopying(true)
                      try {
                        await copyMeal(prevDate, date, meal.id)
                      } finally {
                        setCopying(false)
                      }
                    }}
                    title={tr("Скопировать этот приём пищи с предыдущего дня")}
                  >
                    {tr("↻ Как")} {date === today ? tr("вчера") : tr("в прошлый день")}
                  </button>
                )}
              </div>
            </div>
          </section>
        )
      })}

      {calendar && <MonthCalendar value={date} onPick={(d) => { setDate(d); setCalendar(false) }} onClose={() => setCalendar(false)} />}
      {adding && <AddFoodSheet date={date} meal={adding} onClose={() => setAdding(null)} />}
      {editing && <EntryDetailSheet entry={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
