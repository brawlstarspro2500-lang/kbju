import { tr } from '../i18n'
import { useState } from 'react'
import type { MealType } from '../db/db'
import { MEALS } from '../db/repo'
import { macrosFor, validateGrams, type Per100 } from '../lib/food'
import { fmt, parseNum } from '../lib/num'
import Sheet from '../components/Sheet'
import { NumberRow, Section, Segmented } from '../components/ui'

const QUICK = [50, 100, 150, 200, 250]

/** Ввод веса порции: для добавления в дневник и для правки записи. */
export default function PortionSheet({
  title,
  name,
  per100,
  initialGrams,
  meal,
  approx,
  onClose,
  onSave,
  onDelete,
  saveLabel = tr("Добавить"),
  deleteLabel = tr("Удалить из дневника"),
}: {
  title: string
  name: string
  per100: Per100
  initialGrams?: number
  meal?: MealType
  approx?: boolean
  onClose: () => void
  onSave: (grams: number, meal: MealType) => Promise<void> | void
  onDelete?: () => Promise<void>
  saveLabel?: string
  deleteLabel?: string
}) {
  const [grams, setGrams] = useState(initialGrams ? String(initialGrams).replace('.', ',') : '')
  const [mealSel, setMealSel] = useState<MealType>(meal ?? 'breakfast')
  const [error, setError] = useState<string | null>(null)
  const g = parseNum(grams)
  const m = macrosFor(per100, g ?? 0)
  const pre = approx ? '≈ ' : ''

  async function save() {
    const err = validateGrams(g)
    if (err) return setError(err)
    try {
      await onSave(g!, mealSel)
      onClose()
    } catch {
      setError(tr("Не удалось сохранить. Попробуйте ещё раз."))
    }
  }

  return (
    <Sheet title={title} onClose={onClose} action={{ label: saveLabel, onClick: save }}>
      <div className="portion-name">
        {name}
        {approx && <span className="badge">{tr("примерно")}</span>}
      </div>
      <p className="muted center small">
        {tr('На 100 г')}: {pre}
        {fmt(per100.kcal)} {tr("ккал · Б")} {fmt(per100.protein, 1)} {tr("· Ж")} {fmt(per100.fat, 1)} {tr("· У")} {fmt(per100.carbs, 1)}
      </p>
      <Section>
        <NumberRow label={tr("Вес порции")} value={grams} onChange={(v) => { setGrams(v); setError(null) }} unit={tr("г")} placeholder="100" />
      </Section>
      <div className="chips">
        {QUICK.map((q) => (
          <button key={q} className="chip" onClick={() => { setGrams(String(q)); setError(null) }}>
            {q} {tr("г")}
          </button>
        ))}
      </div>
      <div className="card portion-total">
        <div className="portion-kcal">
          {pre}
          {fmt(m.kcal)} <span className="muted">{tr("ккал")}</span>
        </div>
        <div className="portion-macros">
          <span>{tr("Б")} {fmt(m.protein, 1)} {tr("г")}</span>
          <span>{tr("Ж")} {fmt(m.fat, 1)} {tr("г")}</span>
          <span>{tr("У")} {fmt(m.carbs, 1)} {tr("г")}</span>
        </div>
      </div>
      {meal && (<Section title={tr("Приём пищи")}>
        <div className="row">
          <Segmented<MealType> value={mealSel} onChange={setMealSel} options={MEALS.map((x) => ({ value: x.id, label: x.label }))} />
        </div>
      </Section>)}
      {error && <p className="error-text">{error}</p>}
      <div className="actions">
        <button className="btn wide" onClick={save}>
          {saveLabel}
        </button>
        {onDelete && (
          <button
            className="btn wide danger-plain"
            onClick={async () => {
              if (!confirm(`${deleteLabel}: «${name}»?`)) return
              await onDelete()
              onClose()
            }}
          >
            {deleteLabel}
          </button>
        )}
      </div>
    </Sheet>
  )
}
