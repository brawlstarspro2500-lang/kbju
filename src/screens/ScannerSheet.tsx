import { tr } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import Sheet from '../components/Sheet'
import { Section } from '../components/ui'
import { cleanBarcode, isValidBarcode, normalizeScanned } from '../lib/barcode'

/** Сканер штрихкода камерой + ручной ввод цифр. */
export default function ScannerSheet({ onClose, onCode }: { onClose: () => void; onCode: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [camError, setCamError] = useState<string | null>(null)
  const [starting, setStarting] = useState(true)
  const [manual, setManual] = useState('')
  const [manualError, setManualError] = useState<string | null>(null)
  const doneRef = useRef(false)
  // Последняя версия обработчика — без перезапуска камеры, если родитель перерисовался.
  const onCodeRef = useRef(onCode)
  onCodeRef.current = onCode

  useEffect(() => {
    let controls: { stop: () => void } | null = null
    let cancelled = false
    ;(async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NoMediaDevices' })
        // Библиотека грузится только при открытии сканера — основное приложение остаётся лёгким.
        const [{ BrowserMultiFormatOneDReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ])
        const hints = new Map()
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E])
        const reader = new BrowserMultiFormatOneDReader(hints, { delayBetweenScanAttempts: 150 })
        const c = await reader.decodeFromConstraints(
          { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
          videoRef.current!,
          (result, _err, ctl) => {
            if (!result || doneRef.current) return
            const code = normalizeScanned(result.getText(), BarcodeFormat[result.getBarcodeFormat()])
            if (!code) return // неудачное распознавание — ждём следующий кадр
            doneRef.current = true
            ctl.stop()
            onCodeRef.current(code)
          },
        )
        if (cancelled) c.stop()
        else controls = c
      } catch (e) {
        const name = (e as Error).name
        setCamError(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? tr("Нет доступа к камере. Разрешите его: Настройки iPhone → Конфиденциальность → Камера (или Настройки → Safari → Камера → «Разрешить»), затем откройте сканер снова.")
            : name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NoMediaDevices'
              ? tr("Камера не найдена. Введите цифры штрихкода вручную.")
              : name === 'NotReadableError'
                ? tr("Камера занята другим приложением. Закройте его и попробуйте снова.")
                : tr("Не удалось включить камеру. Введите цифры штрихкода вручную."),
        )
      } finally {
        if (!cancelled) setStarting(false)
      }
    })()
    return () => {
      cancelled = true
      controls?.stop()
    }
  }, [])

  function submitManual() {
    const code = cleanBarcode(manual)
    if (!isValidBarcode(code)) return setManualError(tr("Проверьте цифры: штрихкод из 8 или 13 цифр, последняя — контрольная."))
    doneRef.current = true
    onCodeRef.current(code)
  }

  return (
    <Sheet title={tr("Штрихкод")} onClose={onClose}>
      {!camError ? (
        <div className="scanner">
          <video ref={videoRef} playsInline muted autoPlay className="scanner-video" />
          <div className="scanner-frame" aria-hidden />
          <p className="scanner-hint">{starting ? tr("Включаем камеру…") : tr("Наведите камеру на штрихкод")}</p>
        </div>
      ) : (
        <div className="card notice">{camError}</div>
      )}
      <Section title={tr("Или введите цифры")} footer={tr("Цифры напечатаны под полосками штрихкода.")}>
        <label className="row">
          <input
            className="row-input text"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="4600000000000"
            value={manual}
            onChange={(e) => {
              setManual(e.target.value)
              setManualError(null)
            }}
          />
          <button className="link strong" onClick={submitManual}>
            {tr("Найти")}
          </button>
        </label>
      </Section>
      {manualError && <p className="error-text">{manualError}</p>}
    </Sheet>
  )
}
