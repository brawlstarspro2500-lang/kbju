import { describe, expect, it } from 'vitest'
import { averageKcal, dailyTotals } from './stats'

const p = { kcal: 200, protein: 10, fat: 5, carbs: 30 }

describe('статистика по дням', () => {
  const entries = [
    { date: '2026-12-01', grams: 100, per100: p },
    { date: '2026-12-01', grams: 50, per100: p },
    { date: '2026-12-03', grams: 200, per100: p },
    { date: '2026-11-20', grams: 999, per100: p }, // вне периода
  ]
  const days = dailyTotals(entries, '2026-11-30', '2026-12-03')
  it('все дни периода по порядку', () => {
    expect(days.map((d) => d.date)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'])
  })
  it('суммы по дням', () => {
    expect(days[1].kcal).toBeCloseTo(300)
    expect(days[1].protein).toBeCloseTo(15)
    expect(days[3].kcal).toBeCloseTo(400)
    expect(days[0]).toMatchObject({ kcal: 0, fiber: 0, logged: false })
  })
  it('среднее только по заполненным дням', () => {
    expect(averageKcal(days)).toBeCloseTo(350)
    expect(averageKcal(dailyTotals([], '2026-12-01', '2026-12-07'))).toBeNull()
  })
  it('30 дней', () => {
    expect(dailyTotals([], '2026-11-06', '2026-12-05')).toHaveLength(30)
  })
})
