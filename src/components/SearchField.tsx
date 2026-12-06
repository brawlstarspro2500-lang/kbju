import { tr } from '../i18n'
export default function SearchField({ value, onChange, placeholder = tr("Поиск") }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="search">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-4-4" />
      </svg>
      <input type="search" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} enterKeyHint="search" />
      {value && (
        <button className="search-clear" onClick={() => onChange('')} aria-label={tr("Очистить")}>
          ×
        </button>
      )}
    </div>
  )
}
