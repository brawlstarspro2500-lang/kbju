import { tr } from '../i18n'
import { useEffect, type ReactNode } from 'react'

// Сколько окон открыто сейчас. Прокрутку страницы под окнами блокируем,
// пока открыто хотя бы одно, и возвращаем, когда закрылось последнее.
let openSheets = 0

/** Полноэкранное окно в стиле iOS: «Отмена» слева, заголовок, действие справа. */
export default function Sheet({
  title,
  onClose,
  closeLabel = tr("Отмена"),
  action,
  children,
}: {
  title: string
  onClose: () => void
  closeLabel?: string
  action?: { label: string; onClick: () => void; disabled?: boolean }
  children: ReactNode
}) {
  useEffect(() => {
    openSheets++
    document.body.style.overflow = 'hidden'
    return () => {
      openSheets = Math.max(0, openSheets - 1)
      if (openSheets === 0) document.body.style.overflow = ''
    }
  }, [])

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
      <header className="sheet-bar">
        <button className="link bar-btn" onClick={onClose}>
          {closeLabel}
        </button>
        <h1 className="sheet-title">{title}</h1>
        {action ? (
          <button className="link bar-btn strong" onClick={action.onClick} disabled={action.disabled}>
            {action.label}
          </button>
        ) : (
          <span className="bar-btn" />
        )}
      </header>
      <div className="sheet-body">{children}</div>
    </div>
  )
}
