import { useEffect, type ReactNode } from 'react'

/** Полноэкранное окно в стиле iOS: «Отмена» слева, заголовок, действие справа. */
export default function Sheet({
  title,
  onClose,
  closeLabel = 'Отмена',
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
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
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
