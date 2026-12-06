import { locale } from '../i18n'
import { tr } from '../i18n'
import { useState } from 'react'
import type { DayTotal } from '../lib/stats'
import { dayLabel, parseDateStr } from '../lib/date'
import { fmt } from '../lib/num'

const W = 340
const H = 180
const PAD = { top: 12, right: 8, bottom: 22, left: 36 }

/** Столбец со скруглёнными (4px) верхними углами, стоящий на базовой линии. */
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h)
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`
}

function niceStep(max: number) {
  for (const s of [5, 10, 25, 50, 100, 250, 500, 1000, 2000]) if (max / s <= 4) return s
  return 5000
}

export default function KcalChart({ days, target, unit = tr("ккал"), min = 500, color }: { days: DayTotal[]; target: number | null; unit?: string; min?: number; color?: string }) {
  const [sel, setSel] = useState<number | null>(null)
  const max = Math.max(target ?? 0, ...days.map((d) => d.kcal), min) * 1.08
  const step = niceStep(max)
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const slot = innerW / days.length
  const gap = Math.max(2, slot * 0.25)
  const bw = slot - gap
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH
  const ticks: number[] = []
  for (let v = 0; v <= max; v += step) ticks.push(v)
  const labelEvery = days.length <= 7 ? 1 : 5
  const selected = sel !== null ? days[sel] : null

  return (
    <div className="chart">
      <div className="chart-readout" aria-live="polite">
        {selected ? (
          <>
            <b>{fmt(selected.kcal)} {unit}</b> · {dayLabel(selected.date)}
            {selected.logged ? ` · ${tr('Б')} ${fmt(selected.protein)} · ${tr('Ж')} ${fmt(selected.fat)} · ${tr('У')} ${fmt(selected.carbs)}` : ' · ' + tr('нет записей')}
          </>
        ) : (
          <span className="muted">{tr("Нажмите на столбец, чтобы увидеть день")}</span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={tr("Калории по дням")}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
            <text x={PAD.left - 6} y={y(t) + 4} className="axis" textAnchor="end">
              {t >= 10000 ? `${t / 1000}k` : t}
            </text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = PAD.left + i * slot + gap / 2
          const h = Math.max(0, y(0) - y(d.kcal))
          return (
            <g key={d.date}>
              {h > 0 && <path d={barPath(x, y(d.kcal), bw, h)} className={'bar-mark' + (sel === i ? ' sel' : '')} style={color ? { fill: color } : undefined} />}
              {i % labelEvery === 0 || i === days.length - 1 ? (
                <text x={x + bw / 2} y={H - 6} className="axis" textAnchor="middle">
                  {days.length <= 7
                    ? parseDateStr(d.date).toLocaleDateString(locale(), { weekday: 'short' })
                    : parseDateStr(d.date).getDate()}
                </text>
              ) : null}
              {/* Область нажатия шире самого столбца */}
              <rect
                x={PAD.left + i * slot}
                y={PAD.top}
                width={slot}
                height={innerH}
                fill="transparent"
                onClick={() => setSel(sel === i ? null : i)}
                style={{ cursor: 'pointer' }}
              />
            </g>
          )
        })}
        {target !== null && (
          <g pointerEvents="none">
            <line x1={PAD.left} x2={W - PAD.right} y1={y(target)} y2={y(target)} className="target-line" />
          </g>
        )}
      </svg>
      {target !== null && (
        <div className="chart-legend">
          <span className="legend-dash" aria-hidden /> {tr("норма")} {fmt(target)} {unit}
        </div>
      )}
    </div>
  )
}
