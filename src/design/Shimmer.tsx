import { tr } from '../i18n'
/** Заглушка-«мерцание», пока что-то загружается. */
export default function Shimmer({ lines = 3 }: { lines?: number }) {
  return (
    <div className="shimmer-block" aria-busy="true" aria-label={tr("Загрузка")}>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="shimmer" style={{ width: `${92 - i * 14}%`, height: i === 0 ? 20 : 14, margin: '8px 0' }} />
      ))}
    </div>
  )
}
