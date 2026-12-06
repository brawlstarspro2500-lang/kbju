import { tr } from '../i18n'
import type { Macros } from '../lib/nutrition'
import { fmt } from '../lib/num'
import { useCountUp } from '../design/motion'
import { usePrefs } from '../settings/prefs'
import { energyValue } from '../settings/units'

function Bar({ label, eaten, target, color }: { label: string; eaten: number; target: number; color: string }) {
  const pct = target > 0 ? Math.min(100, (eaten / target) * 100) : 0
  const left = target - eaten
  return (
    <div className="macro">
      <div className="macro-head">
        <span>{label}</span>
        <span className="muted">
          {fmt(eaten)} / {fmt(target)} {tr("г")}
        </span>
      </div>
      <div className="bar">
        <div className="bar-fill" style={{ width: pct + '%', background: color }} />
      </div>
      <div className={'macro-left' + (left < 0 ? ' over' : '')}>
        {left >= 0 ? tr('осталось {n} г', { n: fmt(left) }) : tr('больше на {n} г', { n: fmt(-left) })}
      </div>
    </div>
  )
}

export default function MacroSummary({ eaten: raw, target, hideKcal }: { eaten: Macros; target: Macros; hideKcal?: boolean }) {
  // Округляем съеденное до целых, чтобы «съедено + осталось» всегда сходилось с нормой.
  const eaten: Macros = { kcal: Math.round(raw.kcal), protein: Math.round(raw.protein), fat: Math.round(raw.fat), carbs: Math.round(raw.carbs) }
  const left = target.kcal - eaten.kcal
  const pct = target.kcal > 0 ? Math.min(1, eaten.kcal / target.kcal) : 0
  const eu = usePrefs().energyUnit
  const el = eu === 'kj' ? tr("кДж") : tr("ккал")
  const shownLeft = useCountUp(energyValue(left, eu))
  const R = 52
  const C = 2 * Math.PI * R
  return (
    <div className="card summary">
      {!hideKcal && (<>
      <div className="kcal">
        <svg viewBox="0 0 120 120" className="ring" aria-hidden>
          <defs>
            <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#34e39b" />
              <stop offset="0.55" stopColor="#16c46a" />
              <stop offset="1" stopColor="#0ea5e9" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r={R} className="ring-bg" />
          <circle
            cx="60"
            cy="60"
            r={R}
            className={'ring-fg' + (left < 0 ? ' over' : '')}
            strokeDasharray={C}
            strokeDashoffset={C * (1 - pct)}
            transform="rotate(-90 60 60)"
          />
        </svg>
        <div className="kcal-text">
          <div className="kcal-big">{fmt(Math.abs(shownLeft))}</div>
          <div className="muted">{left >= 0 ? tr('{u} осталось', { u: el }) : tr('{u} сверх нормы', { u: el })}</div>
        </div>
      </div>
      <div className="kcal-line muted">
        {tr("Съедено")} {fmt(energyValue(eaten.kcal, eu))} {tr("из")} {fmt(energyValue(target.kcal, eu))} {el}
      </div>
      </>)}
      <div className="macros">
        <Bar label={tr("Белки")} eaten={eaten.protein} target={target.protein} color="var(--protein)" />
        <Bar label={tr("Жиры")} eaten={eaten.fat} target={target.fat} color="var(--fat)" />
        <Bar label={tr("Углеводы")} eaten={eaten.carbs} target={target.carbs} color="var(--carbs)" />
      </div>
    </div>
  )
}
