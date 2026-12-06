import { useState } from 'react'
import { checkForUpdate, hasWaitingUpdate } from '../lib/updates'

/** Профиль → «Проверить обновления». */
export default function UpdateButton() {
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run() {
    setBusy(true)
    setMsg(null)
    try {
      const r = await checkForUpdate()
      if (r === 'offline') return setMsg('Нет интернета — проверить обновления не получится.')
      if (r === 'unavailable') return setMsg('Обновления работают в приложении, установленном на экран «Домой».')
      // Даём браузеру пару секунд скачать новую версию.
      await new Promise((res) => setTimeout(res, 2500))
      setMsg((await hasWaitingUpdate()) ? 'Новая версия скачана — нажмите «Обновить» на плашке внизу.' : 'У вас последняя версия.')
    } catch {
      setMsg('Не удалось проверить. Попробуйте позже.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="center">
      <button className="link small" onClick={run} disabled={busy}>
        {busy ? 'Проверяем…' : 'Проверить обновления'}
      </button>
      {msg && <p className="muted small">{msg}</p>}
    </div>
  )
}
