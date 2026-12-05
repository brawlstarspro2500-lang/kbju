import { describe, expect, it } from 'vitest'
import { parseNum, round } from './num'

describe('parseNum', () => {
  it('точка и запятая', () => {
    expect(parseNum('12.5')).toBe(12.5)
    expect(parseNum('12,5')).toBe(12.5)
    expect(parseNum(' 200 ')).toBe(200)
    expect(parseNum('1 200')).toBe(1200)
    expect(parseNum(',5')).toBe(0.5)
  })
  it('мусор → null', () => {
    expect(parseNum('')).toBeNull()
    expect(parseNum('abc')).toBeNull()
    expect(parseNum('1,2,3')).toBeNull()
    expect(parseNum('12г')).toBeNull()
  })
  it('round', () => {
    expect(round(1.005 * 100) / 100).toBeCloseTo(1, 1)
    expect(round(12.345, 1)).toBe(12.3)
  })
})
