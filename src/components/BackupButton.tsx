import { useState } from 'react'
import { deliverBackup, prepareBackup, type PreparedBackup } from '../lib/share'

/** Кнопка «Сохранить копию» с запасным вторым нажатием для iPhone. */
export default function BackupButton({
  label = 'Сохранить копию (экспорт)',
  className = 'link strong',
  onResult,
}: {
  label?: string
  className?: string
  onResult?: (r: { ok: boolean; text: string } | null) => void
}) {
  const [ready, setReady] = useState<PreparedBackup | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(p: PreparedBackup, second: boolean) {
    const r = await deliverBackup(p, second)
    if (r === 'needs_tap') {
      setReady(p)
      onResult?.(null)
      return
    }
    setReady(null)
    if (r === 'shared' || r === 'downloaded')
      onResult?.({ ok: true, text: 'Копия создана. Проверьте, что файл сохранился в «Файлы» или iCloud Drive.' })
  }

  async function onClick() {
    if (busy) return
    setBusy(true)
    try {
      // Если файл уже готов — отдаём сразу, без ожидания (так Safari разрешит меню «Поделиться»).
      if (ready) await run(ready, true)
      else await run(await prepareBackup(), false)
    } catch {
      setReady(null)
      onResult?.({ ok: false, text: 'Не удалось создать копию. Попробуйте ещё раз.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <button className={className} onClick={onClick} disabled={busy}>
      {ready ? 'Файл готов — нажмите, чтобы сохранить' : busy ? 'Готовим файл…' : label}
    </button>
  )
}
