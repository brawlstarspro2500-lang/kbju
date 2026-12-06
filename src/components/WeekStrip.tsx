import { locale } from '../i18n'
import { tr } from '../i18n'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { weekDays } from '../lib/calendar'
import { parseDateStr } from '../lib/date'

/** Лента недели на Главной: точка — день с записями. Нажатие открывает день в Дневнике. */
export default function WeekStrip({ today, onPick, onMore }: { today: string; onPick: (d: string) => void; onMore: () => void }) {
  const days = weekDays(today)
  const logged = useLiveQuery(async () => new Set((await db.entries.where('date').between(days[0], days[6], true, true).toArray()).map((e) => e.date)), [days[0]])
  return (
    <div className="week-strip">
      {days.map((d) => {
        const dt = parseDateStr(d)
        return (
          <button key={d} className={'week-day' + (d === today ? ' today' : '') + (d > today ? ' future' : '')} onClick={() => onPick(d)} disabled={d > today}>
            <span className="wd">{dt.toLocaleDateString(locale(), { weekday: 'short' })}</span>
            <span className="dn">{dt.getDate()}</span>
            <i className={'cal-dot' + (logged?.has(d) ? '' : ' off')} />
          </button>
        )
      })}
      <button className="week-day more" onClick={onMore} aria-label={tr("Открыть календарь")}>
        <span className="wd">{tr("все")}</span>
        <span className="dn">▦</span>
        <i className="cal-dot off" />
      </button>
    </div>
  )
}
