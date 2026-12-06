import { tr } from '../i18n'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, setSetting, type Features, type MealType } from '../db/db'
import { useSetting } from '../db/hooks'
import { sumWater } from '../db/repo'
import { dueReminders } from '../lib/reminders'

/** Напоминания внутри приложения (только для сегодняшнего дня). `tick` — чтобы пересчитывать со временем. */
export default function Reminders({ today, features, tick }: { today: string; features: Features; tick: number }) {
  const dismissed = useSetting('remindersDismissed')
  const data = useLiveQuery(async () => {
    const [entries, water] = await Promise.all([db.entries.where('date').equals(today).toArray(), db.water.where('date').equals(today).toArray()])
    return { meals: new Set<MealType>(entries.map((e) => e.meal)), waterMl: sumWater(water) }
  }, [today, tick])
  if (!data || dismissed === undefined) return null
  const list = dueReminders({ now: new Date(), features, mealsLogged: data.meals, waterMl: data.waterMl, dismissed: dismissed ?? {}, today })
  if (list.length === 0) return null
  return (
    <>
      {list.map((r) => (
        <div className="card reminder" key={r.id}>
          <div>🔔 {r.text}</div>
          <div className="reminder-actions">
            <button className="link" onClick={() => setSetting('remindersDismissed', { ...(dismissed ?? {}), [r.id]: today })}>
              {tr("Скрыть до завтра")}
            </button>
          </div>
        </div>
      ))}
    </>
  )
}
