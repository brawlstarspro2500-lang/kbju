import { locale } from '../i18n'
import { tr } from '../i18n'
import { useState } from 'react'
import type { WeightRecord } from '../db/db'
import { dayLabel, parseDateStr } from '../lib/date'
import { fmt } from '../lib/num'

const W = 340
const H = 170
const PAD = { top: 14, right: 12, bottom: 22, left: 36 }

export default function WeightChart({ records }: { records: WeightRecord[] }) {
  const [sel, setSel] = useState<number | null>(null)
  if (records.length < 2) return <p className="muted center pad">{tr("График появится, когда будет хотя бы две записи веса.")}</p>

  const t0 = parseDateStr(records[0].date).getTime()
  const t1 = parseDateStr(records[records.length - 1].date).getTime()
  const span = Math.max(1, t1 - t0)
  const vals = records.map((r) => r.weightKg)
  const lo = Math.floor(Math.min(...vals) - 0.5)
  const hi = Math.ceil(Math.max(...vals) + 0.5)
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const x = (d: string) => PAD.left + ((parseDateStr(d).getTime() - t0) / span) * innerW
  const y = (v: number) => PAD.top + innerH - ((v - lo) / (hi - lo)) * innerH
  const stepY = hi - lo <= 4 ? 1 : hi - lo <= 10 ? 2 : 5
  const ticks: number[] = []
  for (let v = Math.ceil(lo / stepY) * stepY; v <= hi; v += stepY) ticks.push(v)
  const pts = records.map((r) => `${x(r.date)},${y(r.weightKg)}`).join(' ')
  const selected = sel !== null ? records[sel] : null
  const fmtDay = (d: string) => parseDateStr(d).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })

  return (
    <div className="chart">
      <div className="chart-readout" aria-live="polite">
        {selected ? (
          <>
            <b>{fmt(selected.weightKg, 1)} {tr("кг")}</b> · {dayLabel(selected.date)}
          </>
        ) : (
          <span className="muted">{tr("Нажмите на точку, чтобы увидеть запись")}</span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={tr("Вес по дням")}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
            <text x={PAD.left - 6} y={y(t) + 4} className="axis" textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={H - 6} className="axis">
          {fmtDay(records[0].date)}
        </text>
        <text x={W - PAD.right} y={H - 6} className="axis" textAnchor="end">
          {fmtDay(records[records.length - 1].date)}
        </text>
        <polyline points={pts} className="line-mark" />
        {records.map((r, i) => (
          <g key={r.id} onClick={() => setSel(sel === i ? null : i)} style={{ cursor: 'pointer' }}>
            <circle cx={x(r.date)} cy={y(r.weightKg)} r={14} fill="transparent" />
            <circle cx={x(r.date)} cy={y(r.weightKg)} r={sel === i ? 5.5 : 4} className="dot-mark" />
          </g>
        ))}
      </svg>
    </div>
  )
}
