import { tr } from '../i18n'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { useSetting } from '../db/hooks'
import { deleteWeight, setWeight } from '../db/repo'
import { addDays, dayLabel, todayStr } from '../lib/date'
import { averageOf, dailyTotals, type Metric } from '../lib/stats'
import { usePrefs } from '../settings/prefs'
import { energyValue } from '../settings/units'
import { effectiveTargets } from '../lib/targets'
import { fmt, parseNum } from '../lib/num'
import KcalChart from '../components/KcalChart'
import WeightChart from '../components/WeightChart'
import { NumberRow, Section, Segmented } from '../components/ui'

type Period = '7' | '30'

export default function StatsScreen() {
  const prefs = usePrefs()
  const [period, setPeriod] = useState<Period>('7')
  const [metric, setMetric] = useState<Metric>(prefs.hideCalories ? 'protein' : 'kcal')
  const today = todayStr()
  const from = addDays(today, -(Number(period) - 1))
  const profile = useSetting('profile')
  const entries = useLiveQuery(() => db.entries.where('date').between(from, today, true, true).toArray(), [from, today])
  const weights = useLiveQuery(() => db.weights.orderBy('date').toArray(), [])
  const [weightText, setWeightText] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  if (entries === undefined || weights === undefined || profile === undefined) return null

  const days = dailyTotals(entries, from, today)
  const kj = metric === 'kcal' && prefs.energyUnit === 'kj'
  const conv = (v: number) => (kj ? energyValue(v, 'kj') : v)
  const unit = metric === 'kcal' ? (kj ? tr("кДж") : tr("ккал")) : tr("г")
  const avgRaw = averageOf(days, metric)
  const avg = avgRaw === null ? null : conv(avgRaw)
  const t = profile && prefs.showTargets ? effectiveTargets(profile) : null
  const target = t && metric !== 'fiber' ? conv(t[metric]) : null
  const chartDays = days.map((d) => ({ ...d, kcal: conv(d[metric]) }))
  const COLORS: Record<Metric, string> = { kcal: 'var(--accent)', protein: 'var(--protein)', fat: 'var(--fat)', carbs: 'var(--carbs)', fiber: 'var(--fiber)' }
  const loggedDays = days.filter((d) => d.logged).length
  const lastWeight = weights.length ? weights[weights.length - 1] : null
  const firstWeight = weights.length ? weights[0] : null

  async function saveWeight() {
    const v = parseNum(weightText)
    if (v === null || v < 30 || v > 300) return setMsg({ ok: false, text: tr("Вес — от 30 до 300 кг") })
    await setWeight(today, v)
    setWeightText('')
    setMsg({ ok: true, text: tr("Записано") + (profile ? tr(". Норма в профиле пересчитана по новому весу.") : '') })
  }

  return (
    <>
      <div className="row flat">
        <Segmented<Period>
          value={period}
          onChange={setPeriod}
          options={[
            { value: '7', label: tr("Неделя") },
            { value: '30', label: tr("Месяц") },
          ]}
        />
      </div>

      <div className="tiles">
        <div className="tile">
          <div className="tile-label">{tr("В среднем в день")}</div>
          <div className="tile-value">{avg === null ? '—' : fmt(avg)}</div>
          <div className="tile-sub">{target ? `${unit} · ${tr('норма')} ${fmt(target)}` : unit}</div>
        </div>
        <div className="tile">
          <div className="tile-label">{tr("Дней с записями")}</div>
          <div className="tile-value">
            {loggedDays} <span className="tile-of">{tr("из")} {period}</span>
          </div>
          <div className="tile-sub">{tr("среднее — только по ним")}</div>
        </div>
      </div>

      <section className="section">
        <h2 className="section-title">{tr("По дням")}</h2>
        <div className="card">
          <div className="metric-chips">
            {([['kcal', tr("Калории")], ['protein', tr("Белки")], ['fat', tr("Жиры")], ['carbs', tr("Углеводы")], ['fiber', tr("Клетчатка")]] as [Metric, string][])
              .filter(([m]) => !(m === 'kcal' && prefs.hideCalories))
              .map(([m, label]) => (
                <button key={m} className={'chip' + (metric === m ? ' on' : '')} onClick={() => setMetric(m)}>
                  {label}
                </button>
              ))}
          </div>
          <KcalChart key={period + metric} days={chartDays} target={target} unit={unit} min={metric === 'kcal' ? 500 : 20} color={COLORS[metric]} />
        </div>
      </section>

      <Section title={tr("Вес сегодня")}>
        <NumberRow label={tr("Вес")} value={weightText} onChange={setWeightText} unit={tr("кг")} placeholder={lastWeight ? fmt(lastWeight.weightKg, 1) : '70'} />
        <div className="row">
          <button className="link add" onClick={saveWeight}>
            {tr("Записать вес")}
          </button>
        </div>
      </Section>
      {msg && <p className={msg.ok ? 'ok-text' : 'error-text'}>{msg.text}</p>}

      <section className="section">
        <h2 className="section-title">
          {tr("История веса")}
          {firstWeight && lastWeight && weights.length > 1 && (
            <>
              {' · '}
              {lastWeight.weightKg - firstWeight.weightKg > 0 ? '+' : ''}
              {fmt(lastWeight.weightKg - firstWeight.weightKg, 1)} {tr("кг с")} {dayLabel(firstWeight.date)}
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
                  <span className="row-value strong">{fmt(w.weightKg, 1)} {tr("кг")}</span>
                  <button
                    className="link"
                    aria-label={tr("Удалить запись веса")}
                    onClick={() => confirm(tr('Удалить запись {w} кг ({d})?', { w: fmt(w.weightKg, 1), d: dayLabel(w.date) })) && deleteWeight(w.id)}
                  >
                    {tr("Удалить")}
                  </button>
                </div>
              ))}
          </div>
        )}
      </section>
    </>
  )
}
