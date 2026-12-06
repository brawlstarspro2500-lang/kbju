import { tr } from '../i18n'
import { useState } from 'react'
import type { Macros } from '../lib/nutrition'
import { nutritionFacts, stepServings, SERVING_MAX, SERVING_MIN, type FactRow, type FactsInput } from '../lib/facts'
import { fmt } from '../lib/num'
import { useCountUp } from '../design/motion'
import { haptic } from '../design/haptics'
import { energyValue, useUnits } from '../settings/units'

const CARDS = [
  { key: 'kcal', icon: '🔥', color: 'var(--accent)' },
  { key: 'carbs', icon: '🌾', color: 'var(--carbs)' },
  { key: 'protein', icon: '🥩', color: 'var(--protein)' },
  { key: 'fat', icon: '💧', color: 'var(--fat)' },
  { key: 'fiber', icon: '🌿', color: 'var(--fiber)' },
] as const

function Card({ k, icon, color, value, unit, label, approx, index }: { k: string; icon: string; color: string; value: number; unit: string; label: string; approx: boolean; index: number }) {
  const shown = useCountUp(value, 500)
  return (
    <div className={'nutri-card nutri-' + k} style={{ ['--c' as string]: color, animationDelay: `${index * 55}ms` }}>
      <span className="nutri-icon" aria-hidden>{icon}</span>
      <div className="nutri-label">{label}</div>
      <div className="nutri-value">
        {approx ? '≈ ' : ''}
        {fmt(shown, k === 'kcal' ? 0 : 1)}
        <small>{unit}</small>
      </div>
    </div>
  )
}

/** Пять карточек: калории, углеводы, белки, жиры, клетчатка. Цифры плавно меняются при смене порции. */
export function NutritionCards({ total, approx }: { total: Macros; approx: boolean }) {
  const u = useUnits()
  const labels = { kcal: tr("Калории"), carbs: tr("Углеводы"), protein: tr("Белки"), fat: tr("Жиры"), fiber: tr("Клетчатка") }
  return (
    <div className="nutri-grid" role="group" aria-label={tr("Пищевая ценность порции")}>
      {CARDS.map((c, i) => {
        const raw = c.key === 'kcal' ? total.kcal : (total[c.key] ?? 0)
        const v = c.key === 'kcal' ? energyValue(raw, u.energyUnit) : raw
        return <Card key={c.key} k={c.key} icon={c.icon} color={c.color} label={labels[c.key]} unit={c.key === 'kcal' ? u.energyLabel : tr("г")} value={v} approx={approx} index={i} />
      })}
    </div>
  )
}

/** Выбор числа порций: [−] 1 [+], шаг 0,5. */
export function ServingStepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const step = (d: 1 | -1) => {
    const n = stepServings(value, d)
    if (n !== value) {
      haptic('light')
      onChange(n)
    }
  }
  return (
    <div className="serving">
      <div>
        <div className="serving-title">{tr("Порции")}</div>
        <div className="muted small">{tr("Все значения пересчитываются")}</div>
      </div>
      <div className="stepper" role="group" aria-label={tr("Число порций")}>
        <button className="step-btn" onClick={() => step(-1)} disabled={value <= SERVING_MIN} aria-label={tr("Меньше")}>−</button>
        <output key={value} className="step-val" aria-live="polite">{fmt(value, 1)}</output>
        <button className="step-btn" onClick={() => step(1)} disabled={value >= SERVING_MAX} aria-label={tr("Больше")}>+</button>
      </div>
    </div>
  )
}

const FACT_LABEL: Record<FactRow['key'], string> = {
  fat: tr("Всего жиров"),
  satFat: tr("Насыщенные жиры"),
  carbs: tr("Углеводы"),
  fiber: tr("Клетчатка"),
  sugar: tr("Сахар"),
  protein: tr("Белки"),
  sodium: tr("Натрий"),
}

/** Раскрывающаяся таблица «Пищевая ценность». Показывает только значения, которые есть в данных. */
export function NutritionFacts({ items }: { items: FactsInput[] }) {
  const [open, setOpen] = useState(false)
  const rows = nutritionFacts(items)
  if (rows.length === 0) return null
  return (
    <div className="card facts">
      <button className="facts-head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>{tr("Пищевая ценность")}</span>
        <span className={'chev' + (open ? ' open' : '')} aria-hidden>›</span>
      </button>
      <div className={'facts-body' + (open ? ' open' : '')}>
        <div className="facts-inner">
          {rows.map((r) => (
            <div key={r.key} className={'facts-row' + (r.sub ? ' sub' : '')}>
              <span>{FACT_LABEL[r.key]}</span>
              <b>{fmt(r.value, r.unit === 'mg' ? 0 : 1)} {r.unit === 'mg' ? tr("мг") : tr("г")}</b>
            </div>
          ))}
          <p className="muted small facts-note">{tr("Приблизительная оценка. Значения, которых нет в данных, не показываются.")}</p>
        </div>
      </div>
    </div>
  )
}
