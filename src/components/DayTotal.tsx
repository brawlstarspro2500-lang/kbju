import { tr } from '../i18n'
import type { Macros } from '../lib/nutrition'
import { fmt } from '../lib/num'
import { useCountUp } from '../design/motion'
import { usePrefs } from '../settings/prefs'
import { energyValue } from '../settings/units'

/** Общий КБЖУ: крупные цифры в одну строку. */
export default function DayTotal({
  total,
  title = tr("Итого за день"),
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
        {approx && <span className="badge">{tr("есть примерные значения")}</span>}
      </div>
      <div className={'day-total-grid' + (hideKcal ? ' four' : ' five')}>
        {!hideKcal && (
          <div>
            <b>
              {pre}
              {fmt(kcal)}
            </b>
            <span>{eu === 'kj' ? tr("кДж") : tr("ккал")}</span>
          </div>
        )}
        <div>
          <b style={{ color: 'var(--protein)' }}>
            {pre}
            {fmt(protein)}
          </b>
          <span>{tr("белки, г")}</span>
        </div>
        <div>
          <b style={{ color: 'var(--fat)' }}>
            {pre}
            {fmt(fat)}
          </b>
          <span>{tr("жиры, г")}</span>
        </div>
        <div>
          <b style={{ color: 'var(--carbs)' }}>
            {pre}
            {fmt(carbs)}
          </b>
          <span>{tr("углев., г")}</span>
        </div>
        <div>
          <b style={{ color: 'var(--fiber)' }}>
            {pre}
            {fmt(fiber)}
          </b>
          <span>{tr("клетч., г")}</span>
        </div>
      </div>
      {onOpen && (
        <button className="link small day-total-more" onClick={onOpen}>
          {score ? tr('Оценка дня: {s}/100 →', { s: score }) : showScore ? tr("Итоги и оценка дня от 1 до 100 →") : tr("Итоги дня →")}
        </button>
      )}
    </div>
  )
}
