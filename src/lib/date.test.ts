import { describe, expect, it } from 'vitest'
import { addDays, parseDateStr, toDateStr } from './date'

describe('даты', () => {
  it('формат ГГГГ-ММ-ДД', () => expect(toDateStr(new Date(2026, 0, 5))).toBe('2026-01-05'))
  it('переход через месяц и год', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('разбор', () => expect(toDateStr(parseDateStr('2026-07-15'))).toBe('2026-07-15'))
})
