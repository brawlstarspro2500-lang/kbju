import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { useSetting } from '../db/hooks'
import { deleteWeight, setWeight } from '../db/repo'
import { addDays, dayLabel, todayStr } from '../lib/date'
import { averageKcal, dailyTotals } from '../lib/stats'
import { effectiveTargets } from '../lib/targets'
import { fmt, parseNum } from '../lib/num'
import KcalChart from '../components/KcalChart'
import WeightChart from '../components/WeightChart'
import { NumberRow, Section, Segmented } from '../components/ui'

type Period = '7' | '30'

export default function StatsScreen() {
  const [period, setPeriod] = useState<Period>('7')
  const today = todayStr()
  const from = addDays(today, -(Number(period) - 1))
  const profile = useSetting('profile')
  const entries = useLiveQuery(() => db.entries.where('date').between(from, today, true, true).toArray(), [from, today])
  const weights = useLiveQuery(() => db.weights.orderBy('date').toArray(), [])
  const [weightText, setWeightText] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  if (entries === undefined || weights === undefined || profile === undefined) return null

  const days = dailyTotals(entries, from, today)
  const avg = averageKcal(days)
  const target = profile ? effectiveTargets(profile).kcal : null
  const loggedDays = days.filter((d) => d.logged).length
  const lastWeight = weights.length ? weights[weights.length - 1] : null
  const firstWeight = weights.length ? weights[0] : null

  async function saveWeight() {
    const v = parseNum(weightText)
    if (v === null || v < 30 || v > 300) return setMsg({ ok: false, text: 'Вес — от 30 до 300 кг' })
    await setWeight(today, v)
    setWeightText('')
    setMsg({ ok: true, text: 'Записано' + (profile ? '. Норма в профиле пересчитана по новому весу.' : '') })
  }

  return (
    <>
      <header className="large-title">Статистика</header>

      <div className="row flat">
        <Segmented<Period>
          value={period}
          onChange={setPeriod}
          options={[
            { value: '7', label: 'Неделя' },
            { value: '30', label: 'Месяц' },
          ]}
        />
      </div>

      <div className="tiles">
        <div className="tile">
          <div className="tile-label">В среднем в день</div>
          <div className="tile-value">{avg === null ? '—' : fmt(avg)}</div>
          <div className="tile-sub">{target ? `ккал · норма ${fmt(target)}` : 'ккал'}</div>
        </div>
        <div className="tile">
          <div className="tile-label">Дней с записями</div>
          <div className="tile-value">
            {loggedDays} <span className="tile-of">из {period}</span>
          </div>
          <div className="tile-sub">среднее — только по ним</div>
        </div>
      </div>

      <section className="section">
        <h2 className="section-title">Калории по дням</h2>
        <div className="card">
          <KcalChart key={period} days={days} target={target} />
        </div>
      </section>

      <Section title="Вес сегодня">
        <NumberRow label="Вес" value={weightText} onChange={setWeightText} unit="кг" placeholder={lastWeight ? fmt(lastWeight.weightKg, 1) : '70'} />
        <div className="row">
          <button className="link add" onClick={saveWeight}>
            Записать вес
          </button>
        </div>
      </Section>
      {msg && <p className={msg.ok ? 'ok-text' : 'error-text'}>{msg.text}</p>}

      <section className="section">
        <h2 className="section-title">
          История веса
          {firstWeight && lastWeight && weights.length > 1 && (
            <>
              {' · '}
              {lastWeight.weightKg - firstWeight.weightKg > 0 ? '+' : ''}
              {fmt(lastWeight.weightKg - firstWeight.weightKg, 1)} кг с {dayLabel(firstWeight.date)}
            </>
          )}
        </h2>
        <div className="card">
          <WeightChart records={weights} />
        </div>
        {weights.length > 0 && (
          <div className="group">
            {[...weights]
              .reverse()
              .slice(0, 10)
              .map((w) => (
                <div className="row" key={w.id}>
                  <span className="row-label">{dayLabel(w.date)}</span>
                  <span className="row-value strong">{fmt(w.weightKg, 1)} кг</span>
                  <button
                    className="link"
                    aria-label="Удалить запись веса"
                    onClick={() => confirm(`Удалить запись ${fmt(w.weightKg, 1)} кг (${dayLabel(w.date)})?`) && deleteWeight(w.id)}
                  >
                    Удалить
                  </button>
                </div>
              ))}
          </div>
        )}
      </section>
    </>
  )
}
