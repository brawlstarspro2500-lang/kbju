import { useState } from 'react'
import MonthCalendar from '../components/MonthCalendar'
import ProductsScreen from './ProductsScreen'
import { Segmented } from '../components/ui'
import { usePrefs } from '../settings/prefs'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Entry, type MealType } from '../db/db'
import { useSetting } from '../db/hooks'
import { MEALS, copyMeal, deleteEntry, updateEntry } from '../db/repo'
import { macrosFor, sumEntries } from '../lib/food'
import { addDays, dayLabel, todayStr } from '../lib/date'
import { fmt } from '../lib/num'
import AddFoodSheet from './AddFoodSheet'
import PortionSheet from './PortionSheet'

export default function DiaryScreen({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const prefs = usePrefs()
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
        <button className="nav-arrow" onClick={() => setDate(addDays(date, -1))} aria-label="Предыдущий день">
          ‹
        </button>
        <div className="day-title">
          <button className="day-label as-link" onClick={() => setCalendar(true)} aria-label="Открыть календарь">
            {dayLabel(date, today)} ▾
          </button>
          {date !== today && (
            <button className="link small" onClick={() => setDate(today)}>
              к сегодня
            </button>
          )}
        </div>
        <button className="nav-arrow" onClick={() => setDate(addDays(date, 1))} aria-label="Следующий день">
          ›
        </button>
      </header>

      <div className="row flat">
        <Segmented<'log' | 'products'>
          value={view}
          onChange={setView}
          options={[
            { value: 'log', label: 'Записи' },
            { value: 'products', label: 'Мои продукты' },
          ]}
        />
      </div>
      {view === 'products' && <ProductsScreen embedded />}
      {view === 'log' && (
        <div className="day-chip muted">
          {prefs.hideCalories ? `Б ${fmt(eaten.protein)} · Ж ${fmt(eaten.fat)} · У ${fmt(eaten.carbs)} г` : `${fmt(eaten.kcal)} ккал · Б ${fmt(eaten.protein)} · Ж ${fmt(eaten.fat)} · У ${fmt(eaten.carbs)} г`}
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
              <span className="muted">{items.length > 0 && !prefs.hideCalories ? `${fmt(total.kcal)} ккал` : ''}</span>
            </div>
            {items.length > 0 && (
              <div className="meal-macros">
                Б {fmt(total.protein)} г · Ж {fmt(total.fat)} г · У {fmt(total.carbs)} г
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
                        {e.demo && <span className="badge demo">ДЕМО</span>}
                      </span>
                      <span className="item-sub">
                        {fmt(e.grams)} г · Б {fmt(m.protein, 1)} · Ж {fmt(m.fat, 1)} · У {fmt(m.carbs, 1)}{m.fiber ? ` · К ${fmt(m.fiber, 1)}` : ""}
                      </span>
                    </span>
                    {!prefs.hideCalories && <span className="entry-kcal">{fmt(m.kcal)}</span>}
                  </button>
                )
              })}
              <div className="row meal-actions">
                <button className="link add" onClick={() => setAdding(meal.id)}>
                  + Добавить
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
                    title="Скопировать этот приём пищи с предыдущего дня"
                  >
                    ↻ Как {date === today ? 'вчера' : 'в прошлый день'}
                  </button>
                )}
              </div>
            </div>
          </section>
        )
      })}

      {calendar && <MonthCalendar value={date} onPick={(d) => { setDate(d); setCalendar(false) }} onClose={() => setCalendar(false)} />}
      {adding && <AddFoodSheet date={date} meal={adding} onClose={() => setAdding(null)} />}
      {editing && (
        <PortionSheet
          title="Запись"
          name={editing.name}
          per100={editing.per100}
          initialGrams={editing.grams}
          meal={editing.meal}
          approx={editing.approx}
          saveLabel="Сохранить"
          onClose={() => setEditing(null)}
          onSave={(grams, meal) => updateEntry(editing.id, { grams, meal })}
          onDelete={() => deleteEntry(editing.id)}
        />
      )}
    </>
  )
}
