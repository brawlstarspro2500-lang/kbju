import { describe, expect, it } from 'vitest'
import { formatEnergy, formatMass } from './units'

describe('единицы', () => {
  it('ккал и кДж', () => {
    expect(formatEnergy(100, 'kcal')).toBe('100 ккал')
    expect(formatEnergy(100, 'kj')).toBe('418 кДж')
  })
  it('граммы и унции', () => {
    expect(formatMass(150, 'g')).toBe('150 г')
    expect(formatMass(100, 'oz')).toBe('3,5 унц.')
  })
})
