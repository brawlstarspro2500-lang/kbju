import { tr } from '../i18n'
import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Entry } from '../db/db'
import { addEntry, mealByTime } from '../db/repo'
import { addDays, todayStr } from '../lib/date'
import { frequentFoods } from '../lib/history'
import { useUnits } from '../settings/units'
import { haptic } from '../design/haptics'
import PortionSheet from './PortionSheet'

/** Часто употребляемые продукты за 90 дней — добавить ещё раз в одно касание. */
export default function FrequentView() {
  const u = useUnits()
  const today = todayStr()
  const entries = useLiveQuery(() => db.entries.where('date').aboveOrEqual(addDays(today, -89)).toArray(), [today])
  const list = useMemo(() => (entries ? frequentFoods(entries) : []), [entries])
  const [pick, setPick] = useState<Entry | null>(null)
  if (!entries) return null
  if (list.length === 0) return <p className="muted center pad">{tr("Здесь появятся продукты, которые вы едите чаще всего.")}</p>
  const max = list[0].count
  return (
    <>
      <p className="muted small" style={{ margin: '4px 4px 8px' }}>
        {tr("За последние 90 дней")}
      </p>
      <div className="group">
        {list.map((f) => (
          <button key={f.name} className="row item entry" onClick={() => setPick(f.last)}>
            <span className="item-main">
              <span className="item-name">{f.name}</span>
              <span className="freq-bar">
                <i style={{ width: `${(f.count / max) * 100}%` }} />
              </span>
              <span className="item-sub">
                {f.count} {tr("раз · обычно")} {u.mass(f.avgGrams)}
              </span>
            </span>
            <span className="link strong">+</span>
          </button>
        ))}
      </div>
      {pick && (
        <PortionSheet
          title={tr("Добавить ещё раз")}
          name={pick.name}
          per100={pick.per100}
          initialGrams={pick.grams}
          meal={mealByTime()}
          approx={pick.approx}
          onClose={() => setPick(null)}
          onSave={async (grams, meal) => {
            await addEntry({ date: today, meal, name: pick.name, grams, per100: pick.per100, foodId: pick.foodId, dishId: pick.dishId, approx: pick.approx, ingredients: pick.ingredients, demo: pick.demo })
            haptic('success')
          }}
        />
      )}
    </>
  )
}
