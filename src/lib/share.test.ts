import { describe, expect, it } from 'vitest'
import { backupDue } from './share'

const DAY = 24 * 3600 * 1000
const now = 1_800_000_000_000

describe('напоминание о резервной копии', () => {
  it('нет данных — не напоминаем', () => expect(backupDue(null, null, false, now)).toBe(false))
  it('копии ещё не было', () => expect(backupDue(null, null, true, now)).toBe(true))
  it('копия 3 дня назад — рано', () => expect(backupDue(now - 3 * DAY, null, true, now)).toBe(false))
  it('копия 8 дней назад — пора', () => expect(backupDue(now - 8 * DAY, null, true, now)).toBe(true))
  it('«позже» — молчим до срока', () => {
    expect(backupDue(null, now + DAY, true, now)).toBe(false)
    expect(backupDue(null, now - 1, true, now)).toBe(true)
  })
})
