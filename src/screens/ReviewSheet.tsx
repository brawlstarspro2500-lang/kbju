import { tr } from '../i18n'
import { per100Of } from '../lib/food'
import { useRef, useState } from 'react'
import type { AiResult, Confidence, FoodSource } from '../ai'
import type { Food, MealType } from '../db/db'
import { MEALS, MEAL_LABEL, addEntries } from '../db/repo'
import { macrosFor, scaleGrams, sumEntries, validateGrams, type Per100 } from '../lib/food'
import { fmt, parseNum } from '../lib/num'
import Sheet from '../components/Sheet'
import { Section, Segmented } from '../components/ui'
import PickFoodSheet from './PickFoodSheet'
import { combineItems } from '../lib/combine'
import { usePrefs } from '../settings/prefs'
import { haptic } from '../design/haptics'
import { reducedMotion } from '../design/motion'
import { NutritionCards, NutritionFacts, ServingStepper } from '../components/FoodNutrition'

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

const CONF_LABEL: Record<Confidence, string> = { high: tr("уверенно"), medium: tr("примерно"), low: tr("не уверен") }
const SOURCE_LABEL: Record<FoodSource, string> = { my: tr("из ваших продуктов"), off: 'Open Food Facts', ai: tr("оценка ИИ") }

/** Проверка результата ИИ: можно менять названия и граммы, удалять и добавлять продукты. */
export default function ReviewSheet({
  date,
  meal,
  result,
  onClose,
  onDone,
  thumb,
  photoUrl,
  onRefine,
}: {
  date: string
  meal: MealType
  result: AiResult
  onClose: () => void
  onDone: () => void
  /** Миниатюра фото — сохраняется в записи, только если включено в настройках. */
  thumb?: string
  /** Фото для шапки экрана (только показ, не сохраняется). */
  photoUrl?: string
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
  const [servings, setServings] = useState(1)
  const [editingName, setEditingName] = useState(false)
  const [saved, setSaved] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)

  const update = (key: number, patch: Partial<Row>) => {
    setError(null)
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }
  // Граммы в строках — на 1 порцию; всё считаем и сохраняем с учётом числа порций
  const scaled = rows.map((r) => ({ per100: r.per100, grams: (parseNum(r.grams) ?? 0) * servings }))
  const total = sumEntries(scaled)
  const asOne = asDish && rows.length > 1
  const title = asOne ? dishName.trim() || tr('Блюдо') : rows[0]?.name.trim() || tr('Еда')
  const anyAi = rows.some((r) => r.ai)

  async function save() {
    if (saving) return
    if (rows.length === 0) return setError(tr("Список пуст — добавьте хотя бы один продукт"))
    for (const r of rows) {
      if (!r.name.trim()) return setError(tr("У каждого продукта должно быть название"))
      const err = validateGrams(parseNum(r.grams))
      if (err) return setError(`${r.name}: ${err.toLowerCase()}`)
    }
    if (asDish && rows.length > 1 && !dishName.trim()) return setError(tr("Введите название блюда"))
    setSaving(true)
    const photo = prefs.saveThumbnails && thumb ? { photo: thumb } : {}
    const demo = result.demo ? { demo: true } : {}
    try {
      if (asDish && rows.length > 1) {
        const parts = rows.map((r) => ({ name: r.name.trim(), grams: scaleGrams(parseNum(r.grams)!, servings), per100: r.per100 }))
        const c = combineItems(parts)
        await addEntries([
          { date, meal: mealSel, name: dishName.trim(), grams: c.grams, per100: c.per100, approx: rows.some((r) => r.ai), ingredients: parts.map((x) => ({ name: x.name, grams: x.grams })), ...photo, ...demo },
        ])
      } else {
        await addEntries(
          rows.map((r, i) => ({
            date,
            meal: mealSel,
            name: r.name.trim(),
            grams: scaleGrams(parseNum(r.grams)!, servings),
            per100: r.per100,
            approx: r.ai,
            ...(r.foodId ? { foodId: r.foodId } : {}),
            ...(i === 0 ? photo : {}),
            ...demo,
          })),
        )
      }
      haptic('success')
      // Короткая анимация «сохранено», затем закрываем (без задержки при «меньше движения»)
      setSaved(true)
      if (reducedMotion()) onDone()
      else setTimeout(onDone, 750)
    } catch {
      setError(tr("Не удалось сохранить. Ничего не записано — попробуйте ещё раз."))
      setSaving(false)
    }
  }

  return (
    <Sheet title={tr("Проверьте")} onClose={onClose} closeLabel={tr("Назад")} action={{ label: tr("Добавить"), onClick: save, disabled: saving }}>
      <div className="food-hero">
        {photoUrl ? <img src={photoUrl} alt={tr("Фото еды")} /> : <div className="food-hero-empty" aria-hidden>🍽</div>}
        <div className="food-hero-info">
          <span className="meal-pill">{MEAL_LABEL[mealSel]}</span>
          {result.category && result.category !== mealSel && (
            <button className="meal-hint" onClick={() => setMealSel(result.category!)}>
              {tr("ИИ предлагает")}: {MEAL_LABEL[result.category]}
            </button>
          )}
        </div>
      </div>
      <div className="food-title-row">
        {editingName ? (
          <input
            ref={nameRef}
            className="food-title-input"
            autoFocus
            value={asOne ? dishName : rows[0]?.name ?? ''}
            onChange={(e) => (asOne ? setDishName(e.target.value) : rows[0] && update(rows[0].key, { name: e.target.value }))}
            onBlur={() => setEditingName(false)}
            onKeyDown={(e) => e.key === 'Enter' && setEditingName(false)}
            aria-label={tr("Название блюда")}
          />
        ) : (
          <h2 className="food-title">{title}</h2>
        )}
        <button className="edit-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => setEditingName((v) => !v)} aria-label={tr("Изменить название")}>
          ✎ {tr("Изменить")}
        </button>
      </div>

      {rows.length > 0 && (
        <>
          <NutritionCards total={total} approx={anyAi} />
          <ServingStepper value={servings} onChange={setServings} />
        </>
      )}

      {result.demo && <div className="card notice warn"><b>{tr("ДЕМО-РЕЖИМ.")}</b> {tr("Это пример ответа без настоящего ИИ — цифры выдуманы. Выберите провайдера ИИ в Настройках.")}</div>}
      {result.question && onRefine && (
        <div className="card question">
          <div className="question-q">🤔 {result.question}</div>
          <div className="question-row">
            <input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder={tr("Ваш ответ")} aria-label={tr("Ответ на вопрос ИИ")} />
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
              {refining ? '…' : tr("Уточнить")}
            </button>
          </div>
        </div>
      )}

      {rows.length > 1 && (
        <div className="card dish-box">
          <label className="dish-toggle">
            <input type="checkbox" className="switch" checked={asDish} onChange={(e) => setAsDish(e.target.checked)} />
            <span>{tr("Записать одним блюдом")}</span>
          </label>
          {asDish && <input className="review-name" value={dishName} onChange={(e) => setDishName(e.target.value)} placeholder={tr("Название блюда")} aria-label={tr("Название блюда")} />}
          <div className="muted small">{asDish ? tr("Ингредиенты сохранятся в записи — их видно в подробностях.") : tr("Каждый ингредиент — отдельной строкой.")}</div>
        </div>
      )}

      {rows.length > 0 && <h2 className="section-title ingredients-title">{rows.length > 1 || asOne ? tr("Ингредиенты") : tr("Продукт")}{servings !== 1 ? ` · ${tr('на 1 порцию')}` : ''}</h2>}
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
                aria-label={tr("Название")}
                autoComplete="off"
              />
              <button
                className="review-del"
                aria-label={tr('Убрать «{n}»', { n: r.name })}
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
                aria-label={tr("Граммы")}
              />
              <span className="muted">{tr("г")}</span>
              {r.ai && r.source && <span className="badge">{SOURCE_LABEL[r.source]}</span>}
              {r.ai && r.confidence && <span className={'badge conf-' + r.confidence}>{CONF_LABEL[r.confidence]}</span>}
              {!r.ai && <span className="badge">{tr("из моих продуктов")}</span>}
            </div>
            {r.gramsMin !== undefined && r.gramsMax !== undefined && (
              <div className="range">
                <span className="muted small">{tr('Оценка порции')}: {fmt(r.gramsMin)}–{fmt(r.gramsMax)} {tr("г")}</span>
                <div className="chips">
                  {[r.gramsMin, Math.round((r.gramsMin + r.gramsMax) / 2), r.gramsMax].map((g) => (
                    <button key={g} className="chip" onClick={() => update(r.key, { grams: String(g) })}>
                      {fmt(g)} {tr("г")}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="review-macros">
              <b>
                {pre}
                {fmt(m.kcal)} {tr("ккал")}
              </b>
              <span>
                {tr("Б")} {pre}
                {fmt(m.protein, 1)} {tr("· Ж")} {pre}
                {fmt(m.fat, 1)} {tr("· У")} {pre}
                {fmt(m.carbs, 1)}
                {m.fiber ? ` · ${tr('К')} ${pre}${fmt(m.fiber, 1)}` : ''}
              </span>
            </div>
            <div className="muted small">
              {tr('на 100 г')}: {pre}
              {fmt(r.per100.kcal)} {tr("ккал")}
            </div>
          </div>
        )
      })}
      <button className="btn wide secondary" onClick={() => setPicking(true)}>
        {tr("+ Добавить продукт")}
      </button>

      {rows.length > 0 && <NutritionFacts items={scaled} />}

      <div className="card notice">
        {tr("Значения со знаком ≈ —")} <b>{tr("примерная оценка ИИ")}</b>{tr(". Поправьте названия и граммы — КБЖУ пересчитаются. Без нажатия «Добавить» ничего не")}
        {tr("сохранится.")}
        {result.dropped > 0 && <> {tr("Ещё")} {result.dropped} {tr("поз. ИИ определил неправдоподобно — они убраны.")}</>}
        {result.comment && (
          <>
            <br />
            <i>{tr('ИИ')}: {result.comment}</i>
          </>
        )}
      </div>

      <Section title={tr("Приём пищи")}>
        <div className="row">
          <Segmented<MealType> value={mealSel} onChange={setMealSel} options={MEALS.map((x) => ({ value: x.id, label: x.label }))} />
        </div>
      </Section>

      {error && <p className="error-text">{error}</p>}
      <div className="actions">
        <button className="btn wide" onClick={save} disabled={saving || rows.length === 0}>
          {asDish && rows.length > 1 ? tr("Добавить блюдо в дневник") : tr('Добавить в дневник') + (rows.length ? ` (${rows.length})` : '')}
        </button>
      </div>

      {saved && (
        <div className="save-done" role="status">
          <svg viewBox="0 0 52 52" aria-hidden><circle cx="26" cy="26" r="24" /><path d="M14 27l8 8 16-17" /></svg>
          <span>{tr("Добавлено в дневник")}</span>
        </div>
      )}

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
