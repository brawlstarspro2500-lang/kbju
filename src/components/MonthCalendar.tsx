import { locale } from '../i18n'
import { tr } from '../i18n'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { monthGrid } from '../lib/calendar'
import { parseDateStr, todayStr } from '../lib/date'
import Sheet from './Sheet'

const WEEK = [tr("пн"), tr("вт"), tr("ср"), tr("чт"), tr("пт"), tr("сб"), tr("вс")]

/** Календарь месяца: точки — дни с записями. */
export default function MonthCalendar({ value, onPick, onClose }: { value: string; onPick: (d: string) => void; onClose: () => void }) {
  const v = parseDateStr(value)
  const [ym, setYm] = useState({ y: v.getFullYear(), m: v.getMonth() })
  const grid = monthGrid(ym.y, ym.m)
  const first = grid.flat().find(Boolean)!
  const last = [...grid.flat()].reverse().find(Boolean)!
  const logged = useLiveQuery(async () => new Set((await db.entries.where('date').between(first, last, true, true).toArray()).map((e) => e.date)), [first, last])
  const today = todayStr()
  const title = new Date(ym.y, ym.m, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' })
  const shift = (k: number) => setYm(({ y, m }) => ({ y: m + k < 0 ? y - 1 : m + k > 11 ? y + 1 : y, m: (m + k + 12) % 12 }))

  return (
    <Sheet title={tr("Календарь")} onClose={onClose} closeLabel={tr("Закрыть")}>
      <div className="cal-head">
        <button className="nav-arrow" onClick={() => shift(-1)} aria-label={tr("Предыдущий месяц")}>
          ‹
        </button>
        <div className="cal-title">{title}</div>
        <button className="nav-arrow" onClick={() => shift(1)} aria-label={tr("Следующий месяц")}>
          ›
        </button>
      </div>
      <div className="card cal">
        <div className="cal-row cal-week">
          {WEEK.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        {grid.map((week, i) => (
          <div className="cal-row" key={i}>
            {week.map((d, j) =>
              d ? (
                <button
                  key={d}
                  className={'cal-day' + (d === value ? ' sel' : '') + (d === today ? ' today' : '')}
                  onClick={() => onPick(d)}
                  aria-label={parseDateStr(d).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })}
                >
                  {parseDateStr(d).getDate()}
                  {logged?.has(d) && <i className="cal-dot" />}
                </button>
              ) : (
                <span key={'e' + j} />
              ),
            )}
          </div>
        ))}
      </div>
      <button className="btn wide secondary" onClick={() => onPick(today)}>
        {tr("К сегодня")}
      </button>
    </Sheet>
  )
}
