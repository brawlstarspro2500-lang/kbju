import { tr } from '../i18n'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { addWater, sumWater, undoLastWater } from '../db/repo'
import { fmt } from '../lib/num'

/** Карточка воды на экране дня. Показывается, только если учёт воды включён в Профиле. */
export default function WaterCard({ date, goalMl }: { date: string; goalMl: number }) {
  const list = useLiveQuery(() => db.water.where('date').equals(date).toArray(), [date])
  const [busy, setBusy] = useState(false)
  if (!list) return null
  const total = sumWater(list)
  const pct = Math.min(100, (total / goalMl) * 100)
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="card water">
      <div className="water-head">
        <b>{tr("💧 Вода")}</b>
        <span className="muted">
          {fmt(total)} {tr("из")} {fmt(goalMl)} {tr("мл")}
        </span>
      </div>
      <div className="bar">
        <div className="bar-fill" style={{ width: pct + '%', background: 'var(--link)' }} />
      </div>
      <div className="water-actions">
        {[250, 500].map((ml) => (
          <button key={ml} className="chip" disabled={busy} onClick={() => run(() => addWater(date, ml))}>
            +{ml} {tr("мл")}
          </button>
        ))}
        {list.length > 0 && (
          <button className="link small" disabled={busy} onClick={() => run(() => undoLastWater(date))}>
            {tr("Отменить последнее")}
          </button>
        )}
      </div>
    </div>
  )
}
