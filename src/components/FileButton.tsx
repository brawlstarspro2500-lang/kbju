import { useState } from 'react'
import { deliverFile } from '../lib/share'

/** Кнопка «отдать файл» с запасным вторым нажатием для iPhone (Safari разрешает «Поделиться» только сразу после касания). */
export default function FileButton({
  label,
  makeFile,
  onResult,
  className = 'link',
}: {
  label: string
  makeFile: () => Promise<File>
  onResult?: (r: { ok: boolean; text: string } | null) => void
  className?: string
}) {
  const [ready, setReady] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  async function click() {
    if (busy) return
    setBusy(true)
    try {
      const file = ready ?? (await makeFile())
      const r = await deliverFile(file, !!ready)
      if (r === 'needs_tap') return setReady(file)
      setReady(null)
      if (r !== 'cancelled') onResult?.({ ok: true, text: `Файл ${file.name} готов. Проверьте, что он сохранился.` })
    } catch {
      setReady(null)
      onResult?.({ ok: false, text: 'Не удалось создать файл. Попробуйте ещё раз.' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <button className={className} onClick={click} disabled={busy}>
      {ready ? 'Файл готов — нажмите, чтобы сохранить' : busy ? 'Готовим…' : label}
    </button>
  )
}
