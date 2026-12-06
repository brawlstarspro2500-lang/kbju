import { describe, expect, it } from 'vitest'
import { monthGrid, weekDays, weekStart } from './calendar'

describe('календарь', () => {
  it('неделя с понедельника', () => {
    expect(weekStart('2026-12-06')).toBe('2026-11-30') // воскресенье → понедельник
    expect(weekStart('2026-11-30')).toBe('2026-11-30')
    expect(weekDays('2026-12-02')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
  })
  it('сетка декабря 2026: начинается со вторника, 31 день', () => {
    const g = monthGrid(2026, 11)
    expect(g[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
    expect(g.flat().filter(Boolean)).toHaveLength(31)
    expect(g.every((w) => w.length === 7)).toBe(true)
  })
  it('февраль невисокосного года', () => {
    expect(monthGrid(2027, 1).flat().filter(Boolean)).toHaveLength(28)
  })
})
