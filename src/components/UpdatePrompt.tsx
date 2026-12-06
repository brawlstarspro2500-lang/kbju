import { tr } from '../i18n'
import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { checkForUpdate, setRegistration } from '../lib/updates'

/** Плашка «Есть обновление». Данные при обновлении не трогаются — меняется только код приложения. */
export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, r) {
      setRegistration(r)
    },
  })

  useEffect(() => {
    // При каждом возвращении в приложение и раз в час — спрашиваем, нет ли новой версии.
    const check = () => {
      if (document.visibilityState === 'visible') void checkForUpdate().catch(() => {})
    }
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    const timer = setInterval(check, 60 * 60 * 1000)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
      clearInterval(timer)
    }
  }, [])

  if (!needRefresh) return null
  return (
    <div className="toast">
      <span>{tr("Доступна новая версия")}</span>
      <button className="link" onClick={() => setNeedRefresh(false)}>
        {tr("Позже")}
      </button>
      <button className="btn small" onClick={() => updateServiceWorker(true)}>
        {tr("Обновить")}
      </button>
    </div>
  )
}
