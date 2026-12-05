import { describe, expect, it } from 'vitest'
import { addDays, dayLabel, parseDateStr, toDateStr } from './date'

describe('даты', () => {
  it('формат ГГГГ-ММ-ДД', () => expect(toDateStr(new Date(2026, 0, 5))).toBe('2026-01-05'))
  it('переход через месяц и год', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('разбор', () => expect(toDateStr(parseDateStr('2026-07-15'))).toBe('2026-07-15'))
})

describe('подпись дня', () => {
  it('сегодня, вчера, завтра', () => {
    expect(dayLabel('2026-12-05', '2026-12-05')).toBe('Сегодня')
    expect(dayLabel('2026-12-04', '2026-12-05')).toBe('Вчера')
    expect(dayLabel('2026-12-06', '2026-12-05')).toBe('Завтра')
  })
  it('другие дни — с датой', () => {
    expect(dayLabel('2026-12-01', '2026-12-05')).toMatch(/1 декабря/)
  })
})
