import type { Macros } from '../lib/nutrition'
import { fmt } from '../lib/num'

function Bar({ label, eaten, target, color }: { label: string; eaten: number; target: number; color: string }) {
  const pct = target > 0 ? Math.min(100, (eaten / target) * 100) : 0
  const left = target - eaten
  return (
    <div className="macro">
      <div className="macro-head">
        <span>{label}</span>
        <span className="muted">
          {fmt(eaten)} / {fmt(target)} г
        </span>
      </div>
      <div className="bar">
        <div className="bar-fill" style={{ width: pct + '%', background: color }} />
      </div>
      <div className={'macro-left' + (left < 0 ? ' over' : '')}>
        {left >= 0 ? `осталось ${fmt(left)} г` : `больше на ${fmt(-left)} г`}
      </div>
    </div>
  )
}

export default function MacroSummary({ eaten: raw, target, hideKcal }: { eaten: Macros; target: Macros; hideKcal?: boolean }) {
  // Округляем съеденное до целых, чтобы «съедено + осталось» всегда сходилось с нормой.
  const eaten: Macros = { kcal: Math.round(raw.kcal), protein: Math.round(raw.protein), fat: Math.round(raw.fat), carbs: Math.round(raw.carbs) }
  const left = target.kcal - eaten.kcal
  const pct = target.kcal > 0 ? Math.min(1, eaten.kcal / target.kcal) : 0
  const R = 52
  const C = 2 * Math.PI * R
  return (
    <div className="card summary">
      {!hideKcal && (<>
      <div className="kcal">
        <svg viewBox="0 0 120 120" className="ring" aria-hidden>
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
          <div className="kcal-big">{fmt(Math.abs(left))}</div>
          <div className="muted">{left >= 0 ? 'ккал осталось' : 'ккал сверх нормы'}</div>
        </div>
      </div>
      <div className="kcal-line muted">
        Съедено {fmt(eaten.kcal)} из {fmt(target.kcal)} ккал
      </div>
      </>)}
      <div className="macros">
        <Bar label="Белки" eaten={eaten.protein} target={target.protein} color="var(--protein)" />
        <Bar label="Жиры" eaten={eaten.fat} target={target.fat} color="var(--fat)" />
        <Bar label="Углеводы" eaten={eaten.carbs} target={target.carbs} color="var(--carbs)" />
      </div>
    </div>
  )
}
