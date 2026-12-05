import { useRegisterSW } from 'virtual:pwa-register/react'

/** Плашка «Есть обновление». Данные при обновлении не трогаются — меняется только код приложения. */
export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) return null
  return (
    <div className="toast">
      <span>Доступна новая версия</span>
      <button className="link" onClick={() => setNeedRefresh(false)}>Позже</button>
      <button className="btn small" onClick={() => updateServiceWorker(true)}>Обновить</button>
    </div>
  )
}
