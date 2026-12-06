import { tr } from '../i18n'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Entry } from '../db/db'
import { addEntry, mealByTime } from '../db/repo'
import { macrosFor } from '../lib/food'
import { fmt } from '../lib/num'
import { haptic } from '../design/haptics'
import PortionSheet from '../screens/PortionSheet'

/** Последние разные блюда — добавить ещё раз в одно касание (с проверкой веса). */
export default function RecentDishes({ today, hideKcal }: { today: string; hideKcal: boolean }) {
  const recent = useLiveQuery(async () => {
    // Последние ~3 недели записей — этого хватает, чтобы найти недавние блюда, и не читаем всю базу.
    const since = new Date(Date.now() - 21 * 864e5)
    const sinceStr = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-${String(since.getDate()).padStart(2, '0')}`
    const list = (await db.entries.where('date').aboveOrEqual(sinceStr).toArray()).sort((a, b) => b.createdAt - a.createdAt)
    const seen = new Set<string>()
    const out: Entry[] = []
    for (const e of list) {
      const k = e.name.trim().toLowerCase()
      if (seen.has(k)) continue
      seen.add(k)
      out.push(e)
      if (out.length >= 8) break
    }
    return out
  }, [])
  const [pick, setPick] = useState<Entry | null>(null)
  if (!recent || recent.length === 0) return null
  return (
    <section className="section">
      <h2 className="section-title">{tr("Недавние блюда")}</h2>
      <div className="recent">
        {recent.map((e) => {
          const m = macrosFor(e.per100, e.grams)
          return (
            <button key={e.id} className="recent-card" onClick={() => setPick(e)}>
              <b>{e.name}</b>
              <span>
                {fmt(e.grams)} {tr("г")}{hideKcal ? '' : ` · ${fmt(m.kcal)} ${tr('ккал')}`}
              </span>
              <span className="plus">{tr("+ ещё раз")}</span>
            </button>
          )
        })}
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
    </section>
  )
}
