import { per100Of } from '../lib/food'
import { useState } from 'react'
import type { AiResult, Confidence, FoodSource } from '../ai'
import type { Food, MealType } from '../db/db'
import { MEALS, addEntries } from '../db/repo'
import { macrosFor, sumEntries, validateGrams, type Per100 } from '../lib/food'
import { fmt, parseNum } from '../lib/num'
import Sheet from '../components/Sheet'
import { Section, Segmented } from '../components/ui'
import PickFoodSheet from './PickFoodSheet'
import { combineItems } from '../lib/combine'
import { usePrefs } from '../settings/prefs'
import { haptic } from '../design/haptics'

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
  gramsMin?: number
  gramsMax?: number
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
  thumb,
  onRefine,
}: {
  date: string
  meal: MealType
  result: AiResult
  onClose: () => void
  onDone: () => void
  /** Миниатюра фото — сохраняется в записи, только если включено в настройках. */
  thumb?: string
  /** Ответ на уточняющий вопрос ИИ → пересчитать. */
  onRefine?: (answer: string) => Promise<void>
}) {
  const prefs = usePrefs()
  const [rows, setRows] = useState<Row[]>(() =>
    result.items.map((it, i) => ({ key: i, name: it.name, grams: String(it.grams), gramsMin: it.gramsMin, gramsMax: it.gramsMax, per100: it.per100, confidence: it.confidence, source: it.source, ai: true })),
  )
  const [mealSel, setMealSel] = useState<MealType>(meal)
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [dishName, setDishName] = useState(result.dishName ?? '')
  const [asDish, setAsDish] = useState(!!result.dishName && result.items.length > 1)
  const [answer, setAnswer] = useState('')
  const [refining, setRefining] = useState(false)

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
    if (asDish && rows.length > 1 && !dishName.trim()) return setError('Введите название блюда')
    setSaving(true)
    const photo = prefs.saveThumbnails && thumb ? { photo: thumb } : {}
    const demo = result.demo ? { demo: true } : {}
    try {
      if (asDish && rows.length > 1) {
        const parts = rows.map((r) => ({ name: r.name.trim(), grams: parseNum(r.grams)!, per100: r.per100 }))
        const c = combineItems(parts)
        await addEntries([
          { date, meal: mealSel, name: dishName.trim(), grams: c.grams, per100: c.per100, approx: true, ingredients: parts.map((x) => ({ name: x.name, grams: x.grams })), ...photo, ...demo },
        ])
      } else {
        await addEntries(
          rows.map((r, i) => ({
            date,
            meal: mealSel,
            name: r.name.trim(),
            grams: parseNum(r.grams)!,
            per100: r.per100,
            approx: r.ai,
            ...(r.foodId ? { foodId: r.foodId } : {}),
            ...(i === 0 ? photo : {}),
            ...demo,
          })),
        )
      }
      haptic('success')
      onDone()
    } catch {
      setError('Не удалось сохранить. Ничего не записано — попробуйте ещё раз.')
      setSaving(false)
    }
  }

  return (
    <Sheet title="Проверьте" onClose={onClose} closeLabel="Назад" action={{ label: 'Добавить', onClick: save, disabled: saving }}>
      {result.demo && <div className="card notice warn"><b>ДЕМО-РЕЖИМ.</b> Это пример ответа без настоящего ИИ — цифры выдуманы. Выберите провайдера ИИ в Настройках.</div>}
      {result.question && onRefine && (
        <div className="card question">
          <div className="question-q">🤔 {result.question}</div>
          <div className="question-row">
            <input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Ваш ответ" aria-label="Ответ на вопрос ИИ" />
            <button
              className="btn small"
              disabled={!answer.trim() || refining}
              onClick={async () => {
                setRefining(true)
                try {
                  await onRefine(answer.trim())
                } finally {
                  setRefining(false)
                }
              }}
            >
              {refining ? '…' : 'Уточнить'}
            </button>
          </div>
        </div>
      )}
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

      {rows.length > 1 && (
        <div className="card dish-box">
          <label className="dish-toggle">
            <input type="checkbox" className="switch" checked={asDish} onChange={(e) => setAsDish(e.target.checked)} />
            <span>Записать одним блюдом</span>
          </label>
          {asDish && <input className="review-name" value={dishName} onChange={(e) => setDishName(e.target.value)} placeholder="Название блюда" aria-label="Название блюда" />}
          <div className="muted small">{asDish ? 'Ингредиенты сохранятся в записи — их видно в подробностях.' : 'Каждый ингредиент — отдельной строкой.'}</div>
        </div>
      )}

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
            {r.gramsMin !== undefined && r.gramsMax !== undefined && (
              <div className="range">
                <span className="muted small">Оценка порции: {fmt(r.gramsMin)}–{fmt(r.gramsMax)} г</span>
                <div className="chips">
                  {[r.gramsMin, Math.round((r.gramsMin + r.gramsMax) / 2), r.gramsMax].map((g) => (
                    <button key={g} className="chip" onClick={() => update(r.key, { grams: String(g) })}>
                      {fmt(g)} г
                    </button>
                  ))}
                </div>
              </div>
            )}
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
                {m.fiber ? ` · К ${pre}${fmt(m.fiber, 1)}` : ''}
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
          {asDish && rows.length > 1 ? 'Добавить блюдо в дневник' : `Добавить в дневник${rows.length ? ` (${rows.length})` : ''}`}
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
                per100: per100Of(f),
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
