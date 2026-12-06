import { tr } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { AiError, type AiResult } from '../ai'
import { useAi } from '../ai/registry'
import type { MealType } from '../db/db'
import { MEAL_LABEL } from '../db/repo'
import Sheet from '../components/Sheet'
import ReviewSheet from './ReviewSheet'

const EXAMPLES = [tr("Дабл Биг Тейсти и картошка фри средняя"), tr("Овсянка на молоке 250 г с бананом"), tr("Капучино 300 мл и круассан")]

/** Текстовый помощник: «что я съел» → ИИ → экран проверки. Ничего не сохраняется без подтверждения. */
export default function TextAiSheet({ date, meal, onClose, onDone }: { date: string; meal: MealType; onClose: () => void; onDone: () => void }) {
  const ai = useAi()
  const key = ai.ready
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AiResult | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortRef.current?.abort(), [])

  async function run(extra = '') {
    if (!text.trim() || busy) return
    setBusy(true)
    setError(null)
    const ctrl = new AbortController()
    abortRef.current = ctrl
    try {
      setResult(await ai.recognizeText(extra ? `${text}. ${tr('Уточнение')}: ${extra}` : text, ctrl.signal))
    } catch (e) {
      if (!ctrl.signal.aborted) setError(e instanceof AiError ? e.message : tr("Что-то пошло не так. Попробуйте ещё раз."))
    } finally {
      setBusy(false)
      abortRef.current = null
    }
  }

  return (
    <Sheet title={`${tr('Текстом')} · ${MEAL_LABEL[meal]}`} onClose={onClose}>
      {!key && (
        <div className="card notice warn">
          {tr('Чтобы ИИ считал КБЖУ по описанию, выберите ИИ и добавьте ключ:')} <b>{tr("Настройки → ИИ")}</b> {tr("(Gemini — бесплатно) или включите «Демо».")}
        </div>
      )}
      <section className="section">
        <h2 className="section-title">{tr("Что вы съели?")}</h2>
        <div className="group">
          <textarea
            className="caption"
            rows={4}
            maxLength={1000}
            autoFocus
            placeholder={tr("Например: дабл биг тейсти, картошка фри средняя и кола 0,4")}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setError(null)
            }}
            disabled={busy}
          />
        </div>
        <p className="section-footer">
          {tr("Пишите как удобно: блюда, напитки, вес или количество («2 яйца», «тарелка борща»). Если вес не указан, ИИ возьмёт обычную порцию.")}
        </p>
      </section>

      {!text && (
        <div className="chips">
          {EXAMPLES.map((ex) => (
            <button key={ex} className="chip" onClick={() => setText(ex)}>
              {ex}
            </button>
          ))}
        </div>
      )}

      {error && <div className="card notice warn">{error}</div>}

      <div className="actions">
        <button className="btn wide" onClick={() => run()} disabled={!key || !text.trim() || busy}>
          {busy ? tr("Считаем…") : tr("Посчитать КБЖУ")}
        </button>
        <p className="muted center small">
          {tr("ИИ оценивает по своим знаниям, поэтому цифры примерные — проверьте их на следующем экране.")}
        </p>
      </div>

      {result && (
        <ReviewSheet
          date={date}
          meal={meal}
          result={result}
          onClose={() => setResult(null)}
          onDone={onDone}
          onRefine={async (answer) => {
            setResult(null)
            await run(answer)
          }}
        />
      )}
    </Sheet>
  )
}
