import { useEffect, useRef, useState } from 'react'
import { aiProvider, AiError, type AiResult } from '../ai'
import type { MealType } from '../db/db'
import { MEAL_LABEL } from '../db/repo'
import { shrinkPhoto } from '../lib/image'
import { getApiKey } from '../lib/secret'
import { useAiModel, useApiKey } from '../components/AiSettings'
import Sheet from '../components/Sheet'
import ReviewSheet from './ReviewSheet'

/** Фото еды → ИИ → экран проверки. Ничего не сохраняется без подтверждения. */
export default function PhotoSheet({
  date,
  meal,
  initialFile,
  onClose,
  onDone,
}: {
  date: string
  meal: MealType
  /** Фото, уже снятое кнопкой на главном экране. */
  initialFile?: File
  onClose: () => void
  onDone: () => void
}) {
  const key = useApiKey()
  const model = useAiModel()
  const [photo, setPhoto] = useState<{ base64: string; mimeType: string; previewUrl: string } | null>(null)
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AiResult | null>(null)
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
      setError('Не удалось открыть фото. Попробуйте другое (JPEG, PNG или HEIC).')
    }
  }

  async function recognize() {
    if (!photo || busy) return
    setBusy(true)
    setError(null)
    const ctrl = new AbortController()
    abortRef.current = ctrl
    try {
      const r = await aiProvider.recognize(photo, caption, { apiKey: getApiKey(), model, signal: ctrl.signal })
      setResult(r)
    } catch (e) {
      if (!ctrl.signal.aborted) setError(e instanceof AiError ? e.message : 'Что-то пошло не так. Попробуйте ещё раз.')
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
    <Sheet title={`Фото · ${MEAL_LABEL[meal]}`} onClose={cancel}>
      {!key && (
        <div className="card notice warn">
          Чтобы распознавать еду по фото, добавьте бесплатный ключ Gemini: вкладка <b>Настройки</b> → «Распознавание по фото». Без ключа
          всё остальное работает как обычно.
        </div>
      )}

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
      <input ref={galleryRef} type="file" accept="image/*" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />

      {photo ? (
        <div className="photo-preview">
          <img src={photo.previewUrl} alt="Фото еды" />
        </div>
      ) : (
        <div className="photo-empty muted">Сфотографируйте тарелку сверху, целиком</div>
      )}
      <div className="btn-row">
        <button className="btn secondary" onClick={() => cameraRef.current?.click()} disabled={busy}>
          📷 {photo ? 'Переснять' : 'Камера'}
        </button>
        <button className="btn secondary" onClick={() => galleryRef.current?.click()} disabled={busy}>
          🖼 Галерея
        </button>
      </div>

      <section className="section">
        <h2 className="section-title">Подпись (необязательно)</h2>
        <div className="group">
          <textarea
            className="caption"
            rows={2}
            maxLength={500}
            placeholder="Например: гречка 200 г, жарено на масле"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            disabled={busy}
          />
        </div>
        <p className="section-footer">Вес и способ приготовления из подписи ИИ учтёт в первую очередь — так точнее.</p>
      </section>

      {error && <div className="card notice warn">{error}</div>}

      <div className="actions">
        <button className="btn wide" onClick={recognize} disabled={!photo || !key || busy}>
          {busy ? 'Распознаём… обычно 5–20 секунд' : 'Распознать'}
        </button>
        <p className="muted center small">
          Фото уменьшается и отправляется в Google Gemini без геометки. Не снимайте документы и людей. На телефоне фото не сохраняется.
        </p>
      </div>

      {result && <ReviewSheet date={date} meal={meal} result={result} onClose={() => setResult(null)} onDone={onDone} />}
    </Sheet>
  )
}
