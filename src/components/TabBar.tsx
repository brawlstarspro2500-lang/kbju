import { tr } from '../i18n'
export type Tab = 'home' | 'diary' | 'scanner' | 'analytics' | 'settings'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: tr("Главная"), icon: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z' },
  { id: 'diary', label: tr("Дневник"), icon: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 8h6M9 12h6M9 16h3' },
  { id: 'scanner', label: tr("Сканер"), icon: 'M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 12h8' },
  { id: 'analytics', label: tr("Аналитика"), icon: 'M4 20h16M7 16v-5M12 16V6M17 16v-8' },
  { id: 'settings', label: tr("Настройки"), icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z' },
]

export function TabBar({ tab, onChange }: { tab: Tab | null; onChange: (t: Tab) => void }) {
  const idx = TABS.findIndex((t) => t.id === tab)
  return (
    <nav className="tabbar">
      <span
        className="tab-indicator"
        aria-hidden
        style={{ width: `calc((100% - 12px) / ${TABS.length})`, transform: `translateX(${Math.max(0, idx) * 100}%)`, opacity: idx < 0 || tab === 'scanner' ? 0 : 1 }}
      />
      {TABS.map((t) => (
        <button
          key={t.id}
          className={'tab' + (tab === t.id ? ' active' : '') + (t.id === 'scanner' ? ' tab-scan' : '')}
          onClick={() => onChange(t.id)}
          aria-current={tab === t.id ? 'page' : undefined}
          aria-label={t.label}
        >
          <span className="tab-icon">
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={t.icon} />
            </svg>
          </span>
          <span className="tab-label">{t.label}</span>
        </button>
      ))}
    </nav>
  )
}
