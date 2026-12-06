import { tr } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { AiError, type AiResult } from '../ai'
import { useAi } from '../ai/registry'
import type { MealType } from '../db/db'
import { MEAL_LABEL } from '../db/repo'
import { shrinkPhoto } from '../lib/image'
import { haptic } from '../design/haptics'
import Shimmer from '../design/Shimmer'
import Sheet from '../components/Sheet'
import ConsentSheet from '../components/ConsentSheet'
import ReviewSheet from './ReviewSheet'

type Photo = { base64: string; mimeType: string; previewUrl: string; thumb: string }

/** Фото еды → ИИ → экран проверки (черновик записи). Ничего не сохраняется без подтверждения. */
export default function PhotoSheet({
  date,
  meal,
  initialFile,
  onClose,
  onDone,
}: {
  date: string
  meal: MealType
  /** Фото, уже снятое кнопкой на главном экране или в Сканере. */
  initialFile?: File
  onClose: () => void
  onDone: () => void
}) {
  const ai = useAi()
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AiResult | null>(null)
  const [consent, setConsent] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  useEffect(() => () => abortRef.current?.abort(), [])
  useEffect(() => {
    if (initialFile) void onFile(initialFile)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile])

  async function onFile(f: File | undefined) {
    if (!f) return
    setError(null)
    try {
      setPhoto(await shrinkPhoto(f))
    } catch {
      setError(tr("Не удалось открыть фото. Попробуйте другое (JPEG, PNG или HEIC)."))
    }
  }

  async function recognize(extra = '', consented = false) {
    if (!photo || busy) return
    if (!ai.photoConsent && !consented) return setConsent(true)
    setBusy(true)
    setError(null)
    const ctrl = new AbortController()
    abortRef.current = ctrl
    try {
      const text = [caption, extra].filter((s) => s.trim()).join('. ')
      const r = await ai.recognize(photo, text, ctrl.signal)
      haptic('success')
      setResult(r)
    } catch (e) {
      if (!ctrl.signal.aborted) setError(e instanceof AiError ? e.message : tr("Что-то пошло не так. Попробуйте ещё раз."))
    } finally {
      setBusy(false)
      abortRef.current = null
    }
  }

  function cancel() {
    abortRef.current?.abort()
    onClose()
  }

  return (
    <Sheet title={`${tr('Фото')} · ${MEAL_LABEL[meal]}`} onClose={cancel}>
      {!ai.ready && (
        <div className="card notice warn">
          {tr('Чтобы распознавать еду по фото, выберите ИИ и добавьте ключ:')} <b>{tr("Настройки → ИИ")}</b> {tr("(Gemini — бесплатно). Или включите «Демо», чтобы")}
          {tr("посмотреть, как это работает.")}
        </div>
      )}

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
      <input ref={galleryRef} type="file" accept="image/*" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />

      {photo ? (
        <div className={'photo-preview' + (busy ? ' scanning' : '')}>
          <img src={photo.previewUrl} alt={tr("Фото еды")} />
          {busy && (
            <div className="scan-overlay" aria-hidden>
              <div className="scan-grid-lines" />
              <div className="scan-beam" />
              <i className="corner tl" />
              <i className="corner tr" />
              <i className="corner bl" />
              <i className="corner br" />
            </div>
          )}
        </div>
      ) : (
        <div className="photo-empty muted">{tr("Сфотографируйте тарелку сверху, целиком")}</div>
      )}

      {busy ? (
        <div className="card">
          <div className="scan-status" role="status">
            <span className="pulse-dot" /> {tr("Анализируем еду…")}
          </div>
          <div className="muted small scan-provider">{ai.info.title}</div>
          <div className="nutri-grid skeleton-grid" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="nutri-card skeleton" style={{ animationDelay: `${i * 55}ms` }}>
                <div className="shimmer" style={{ width: '40%', height: 12 }} />
                <div className="shimmer" style={{ width: '70%', height: 22, marginTop: 10 }} />
              </div>
            ))}
          </div>
          <Shimmer lines={2} />
        </div>
      ) : (
        <>
          <div className="btn-row">
            <button className="btn secondary" onClick={() => cameraRef.current?.click()}>
              📷 {photo ? tr("Переснять") : tr("Камера")}
            </button>
            <button className="btn secondary" onClick={() => galleryRef.current?.click()}>
              {tr("🖼 Галерея")}
            </button>
          </div>
          <section className="section">
            <h2 className="section-title">{tr("Подпись (необязательно)")}</h2>
            <div className="group">
              <textarea
                className="caption"
                rows={2}
                maxLength={500}
                placeholder={tr("Например: гречка 200 г, жарено на масле")}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
              />
            </div>
            <p className="section-footer">{tr("Вес и способ приготовления из подписи ИИ учтёт в первую очередь — так точнее.")}</p>
          </section>
        </>
      )}

      {error && <div className="card notice warn">{error}</div>}

      <div className="actions">
        {busy ? (
          <button className="btn wide danger-plain" onClick={() => abortRef.current?.abort()}>
            {tr("Отменить")}
          </button>
        ) : (
          <button className="btn wide scan-cta" onClick={() => recognize()} disabled={!photo || !ai.ready}>
            {error ? tr("Повторить") : ai.id === 'demo' ? tr("Распознать (демо)") : tr("Распознать")}
          </button>
        )}
        <p className="muted center small">{tr("Результат — приблизительная оценка ИИ, не точное измерение. Вы проверите его перед записью.")}</p>
      </div>

      {consent && (
        <ConsentSheet
          provider={ai.id}
          onClose={() => setConsent(false)}
          onAllow={() => {
            setConsent(false)
            // Разрешение только что сохранено — запускаем распознавание сразу
            void recognize('', true)
          }}
        />
      )}
      {result && (
        <ReviewSheet
          date={date}
          meal={meal}
          result={result}
          thumb={photo?.thumb}
          photoUrl={photo?.previewUrl}
          onClose={() => setResult(null)}
          onDone={onDone}
          onRefine={async (answer) => {
            setResult(null)
            await recognize(`Уточнение пользователя: ${answer}`)
          }}
        />
      )}
    </Sheet>
  )
}
