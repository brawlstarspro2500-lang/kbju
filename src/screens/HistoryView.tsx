import { tr } from '../i18n'
import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Entry, type MealType } from '../db/db'
import { MEALS } from '../db/repo'
import { addDays, dayLabel, todayStr } from '../lib/date'
import { macrosFor, sumEntries } from '../lib/food'
import { filterEntries, groupByDate } from '../lib/history'
import { usePrefs } from '../settings/prefs'
import { useUnits } from '../settings/units'
import SearchField from '../components/SearchField'
import { Segmented } from '../components/ui'
import EntryDetailSheet from './EntryDetailSheet'

type Period = '7' | '30' | '90' | 'all'

/** История приёмов пищи: поиск, фильтры, подробности. */
export default function HistoryView() {
  const prefs = usePrefs()
  const u = useUnits()
  const [query, setQuery] = useState('')
  const [period, setPeriod] = useState<Period>('30')
  const [meals, setMeals] = useState<MealType[]>([])
  const [aiOnly, setAiOnly] = useState(false)
  const [open, setOpen] = useState<Entry | null>(null)
  const today = todayStr()
  const from = period === 'all' ? '0000-01-01' : addDays(today, -(Number(period) - 1))
  const entries = useLiveQuery(() => db.entries.where('date').between(from, '9999-12-31', true, true).toArray(), [from])
  const groups = useMemo(() => (entries ? groupByDate(filterEntries(entries, { query, meals, aiOnly })) : []), [entries, query, meals, aiOnly])
  const toggleMeal = (m: MealType) => setMeals((ms) => (ms.includes(m) ? ms.filter((x) => x !== m) : [...ms, m]))

  return (
    <>
      <SearchField value={query} onChange={setQuery} placeholder={tr("Найти блюдо или ингредиент")} />
      <div className="row flat">
        <Segmented<Period>
          value={period}
          onChange={setPeriod}
          options={[
            { value: '7', label: tr("7 дн.") },
            { value: '30', label: tr("30 дн.") },
            { value: '90', label: tr("90 дн.") },
            { value: 'all', label: tr("Всё") },
          ]}
        />
      </div>
      <div className="metric-chips">
        {MEALS.map((m) => (
          <button key={m.id} className={'chip' + (meals.includes(m.id) ? ' on' : '')} onClick={() => toggleMeal(m.id)}>
            {m.label}
          </button>
        ))}
        <button className={'chip' + (aiOnly ? ' on' : '')} onClick={() => setAiOnly(!aiOnly)}>
          {tr("Только ИИ")}
        </button>
      </div>

      {entries && groups.length === 0 && <p className="muted center pad">{tr("Ничего не найдено.")}</p>}
      {groups.map((g) => {
        const t = sumEntries(g.items)
        return (
          <section className="section" key={g.date}>
            <div className="meal-head">
              <h2>{dayLabel(g.date, today)}</h2>
              <span className="muted">{prefs.hideCalories ? `${tr('Б')} ${Math.round(t.protein)} ${tr('г')}` : u.energy(t.kcal)}</span>
            </div>
            <div className="group">
              {g.items.map((e) => {
                const m = macrosFor(e.per100, e.grams)
                return (
                  <button key={e.id} className="row item entry" onClick={() => setOpen(e)}>
                    {e.photo && <img className="hist-thumb" src={e.photo} alt="" />}
                    <span className="item-main">
                      <span className="item-name">
                        {e.name}
                        {e.approx && <span className="badge">≈</span>}
                        {e.demo && <span className="badge demo">{tr("ДЕМО")}</span>}
                      </span>
                      <span className="item-sub">
                        {MEALS.find((x) => x.id === e.meal)?.label} · {u.mass(e.grams)}
                      </span>
                    </span>
                    {!prefs.hideCalories && <span className="entry-kcal">{u.energyNum(m.kcal)}</span>}
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
      {open && <EntryDetailSheet entry={open} onClose={() => setOpen(null)} />}
    </>
  )
}
