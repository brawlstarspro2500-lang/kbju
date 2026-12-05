import { useState } from 'react'
import type { AiResult, Confidence, FoodSource } from '../ai'
import type { Food, MealType } from '../db/db'
import { MEALS, addEntries } from '../db/repo'
import { macrosFor, sumEntries, validateGrams, type Per100 } from '../lib/food'
import { fmt, parseNum } from '../lib/num'
import Sheet from '../components/Sheet'
import { Section, Segmented } from '../components/ui'
import PickFoodSheet from './PickFoodSheet'

interface Row {
  key: number
  name: string
  grams: string
  per100: Per100
  confidence?: Confidence
  source?: FoodSource
  /** true — распознано ИИ (значения примерные). */
  ai: boolean
  foodId?: string
}

const CONF_LABEL: Record<Confidence, string> = { high: 'уверенно', medium: 'примерно', low: 'не уверен' }
const SOURCE_LABEL: Record<FoodSource, string> = { my: 'из ваших продуктов', off: 'Open Food Facts', ai: 'оценка ИИ' }

/** Проверка результата ИИ: можно менять названия и граммы, удалять и добавлять продукты. */
export default function ReviewSheet({
  date,
  meal,
  result,
  onClose,
  onDone,
}: {
  date: string
  meal: MealType
  result: AiResult
  onClose: () => void
  onDone: () => void
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    result.items.map((it, i) => ({ key: i, name: it.name, grams: String(it.grams), per100: it.per100, confidence: it.confidence, source: it.source, ai: true })),
  )
  const [mealSel, setMealSel] = useState<MealType>(meal)
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const update = (key: number, patch: Partial<Row>) => {
    setError(null)
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }
  const total = sumEntries(rows.map((r) => ({ per100: r.per100, grams: parseNum(r.grams) ?? 0 })))
  const anyAi = rows.some((r) => r.ai)

  async function save() {
    if (saving) return
    if (rows.length === 0) return setError('Список пуст — добавьте хотя бы один продукт')
    for (const r of rows) {
      if (!r.name.trim()) return setError('У каждого продукта должно быть название')
      const err = validateGrams(parseNum(r.grams))
      if (err) return setError(`${r.name}: ${err.toLowerCase()}`)
    }
    setSaving(true)
    try {
      await addEntries(
        rows.map((r) => ({
          date,
          meal: mealSel,
          name: r.name.trim(),
          grams: parseNum(r.grams)!,
          per100: r.per100,
          approx: r.ai,
          ...(r.foodId ? { foodId: r.foodId } : {}),
        })),
      )
      onDone()
    } catch {
      setError('Не удалось сохранить. Ничего не записано — попробуйте ещё раз.')
      setSaving(false)
    }
  }

  return (
    <Sheet title="Проверьте" onClose={onClose} closeLabel="Назад" action={{ label: 'Добавить', onClick: save, disabled: saving }}>
      <div className="card notice">
        Значения со знаком ≈ — <b>примерная оценка ИИ</b>. Поправьте названия и граммы — КБЖУ пересчитаются. Без нажатия «Добавить» ничего не
        сохранится.
        {result.dropped > 0 && <> Ещё {result.dropped} поз. ИИ определил неправдоподобно — они убраны.</>}
        {result.comment && (
          <>
            <br />
            <i>ИИ: {result.comment}</i>
          </>
        )}
      </div>

      {rows.map((r) => {
        const m = macrosFor(r.per100, parseNum(r.grams) ?? 0)
        const pre = r.ai ? '≈ ' : ''
        return (
          <div className="card review-item" key={r.key}>
            <div className="review-head">
              <input
                className="review-name"
                value={r.name}
                onChange={(e) => update(r.key, { name: e.target.value })}
                aria-label="Название"
                autoComplete="off"
              />
              <button
                className="review-del"
                aria-label={`Убрать «${r.name}»`}
                onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
              >
                ×
              </button>
            </div>
            <div className="review-grams">
              <input
                className="review-g"
                type="text"
                inputMode="decimal"
                value={r.grams}
                onChange={(e) => update(r.key, { grams: e.target.value })}
                aria-label="Граммы"
              />
              <span className="muted">г</span>
              {r.ai && r.source && <span className="badge">{SOURCE_LABEL[r.source]}</span>}
              {r.ai && r.confidence && <span className={'badge conf-' + r.confidence}>{CONF_LABEL[r.confidence]}</span>}
              {!r.ai && <span className="badge">из моих продуктов</span>}
            </div>
            <div className="review-macros">
              <b>
                {pre}
                {fmt(m.kcal)} ккал
              </b>
              <span>
                Б {pre}
                {fmt(m.protein, 1)} · Ж {pre}
                {fmt(m.fat, 1)} · У {pre}
                {fmt(m.carbs, 1)}
              </span>
            </div>
            <div className="muted small">
              на 100 г: {pre}
              {fmt(r.per100.kcal)} ккал
            </div>
          </div>
        )
      })}

      <button className="btn wide secondary" onClick={() => setPicking(true)}>
        + Добавить продукт
      </button>

      {rows.length > 0 && (
        <div className="card portion-total">
          <div className="muted small">Итого</div>
          <div className="portion-kcal">
            {anyAi ? '≈ ' : ''}
            {fmt(total.kcal)} <span className="muted">ккал</span>
          </div>
          <div className="portion-macros">
            <span>Б {fmt(total.protein, 1)} г</span>
            <span>Ж {fmt(total.fat, 1)} г</span>
            <span>У {fmt(total.carbs, 1)} г</span>
          </div>
        </div>
      )}

      <Section title="Приём пищи">
        <div className="row">
          <Segmented<MealType> value={mealSel} onChange={setMealSel} options={MEALS.map((x) => ({ value: x.id, label: x.label }))} />
        </div>
      </Section>

      {error && <p className="error-text">{error}</p>}
      <div className="actions">
        <button className="btn wide" onClick={save} disabled={saving || rows.length === 0}>
          Добавить в дневник{rows.length ? ` (${rows.length})` : ''}
        </button>
      </div>

      {picking && (
        <PickFoodSheet
          onClose={() => setPicking(false)}
          onPicked={(f: Food, grams: number) =>
            setRows((rs) => [
              ...rs,
              {
                key: Date.now(),
                name: f.name,
                grams: String(grams),
                per100: { kcal: f.kcal, protein: f.protein, fat: f.fat, carbs: f.carbs },
                ai: false,
                foodId: f.id,
              },
            ])
          }
        />
      )}
    </Sheet>
  )
}
