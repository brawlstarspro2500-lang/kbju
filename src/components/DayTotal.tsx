import type { Macros } from '../lib/nutrition'
import { fmt } from '../lib/num'
import { useCountUp } from '../design/motion'
import { usePrefs } from '../settings/prefs'
import { energyValue } from '../settings/units'

/** Общий КБЖУ: крупные цифры в одну строку. */
export default function DayTotal({
  total,
  title = 'Итого за день',
  approx,
  onOpen,
  score,
  hideKcal,
  showScore = true,
}: {
  total: Macros
  title?: string
  approx?: boolean
  onOpen?: () => void
  score?: number | null
  hideKcal?: boolean
  showScore?: boolean
}) {
  const pre = approx ? '≈' : ''
  const eu = usePrefs().energyUnit
  const kcal = useCountUp(energyValue(total.kcal, eu))
  const protein = useCountUp(total.protein)
  const fat = useCountUp(total.fat)
  const carbs = useCountUp(total.carbs)
  const fiber = useCountUp(total.fiber ?? 0)
  return (
    <div className="day-total" aria-label={title}>
      <div className="day-total-title">
        {title}
        {approx && <span className="badge">есть примерные значения</span>}
      </div>
      <div className={'day-total-grid' + (hideKcal ? ' four' : ' five')}>
        {!hideKcal && (
          <div>
            <b>
              {pre}
              {fmt(kcal)}
            </b>
            <span>{eu === 'kj' ? 'кДж' : 'ккал'}</span>
          </div>
        )}
        <div>
          <b style={{ color: 'var(--protein)' }}>
            {pre}
            {fmt(protein)}
          </b>
          <span>белки, г</span>
        </div>
        <div>
          <b style={{ color: 'var(--fat)' }}>
            {pre}
            {fmt(fat)}
          </b>
          <span>жиры, г</span>
        </div>
        <div>
          <b style={{ color: 'var(--carbs)' }}>
            {pre}
            {fmt(carbs)}
          </b>
          <span>углев., г</span>
        </div>
        <div>
          <b style={{ color: 'var(--fiber)' }}>
            {pre}
            {fmt(fiber)}
          </b>
          <span>клетч., г</span>
        </div>
      </div>
      {onOpen && (
        <button className="link small day-total-more" onClick={onOpen}>
          {score ? `Оценка дня: ${score}/100 →` : showScore ? 'Итоги и оценка дня от 1 до 100 →' : 'Итоги дня →'}
        </button>
      )}
    </div>
  )
}
