import { describe, expect, it } from 'vitest'
import { csvField, entriesToCsv } from './csv'
import type { Entry } from '../db/db'

const e = (over: Partial<Entry> = {}): Entry => ({
  id: 'x',
  date: '2026-12-05',
  meal: 'lunch',
  name: 'Суп',
  grams: 300,
  per100: { kcal: 50, protein: 3, fat: 2, carbs: 5, fiber: 1 },
  createdAt: 1,
  ...over,
})

describe('CSV', () => {
  it('кавычки, точка с запятой и переносы строк внутри поля', () => {
    expect(csvField('Борщ "домашний"; со сметаной\nи хлебом')).toBe('"Борщ ""домашний""; со сметаной\nи хлебом"')
  })
  it('формулы Excel обезвреживаются', () => {
    expect(csvField('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"')
    expect(csvField('-5')).toBe('"\'-5"')
  })
  it('русский: BOM, «;», десятичная запятая', () => {
    const csv = entriesToCsv([e({ name: 'Суп; с хлебом' })], 'ru')
    expect(csv.startsWith('﻿"Дата";"Приём пищи"')).toBe(true)
    expect(csv).toContain('"2026-12-05";"Обед";"Суп; с хлебом";"300";"150";"9";"6";"15";"3";"";""')
  })
  it('английский: «,», точка', () => {
    const csv = entriesToCsv([e({ grams: 150, approx: true })], 'en')
    expect(csv).toContain('"2026-12-05","Lunch","Суп","150","75","4.5","3","7.5","1.5","yes",""')
  })
  it('сортировка по дате и времени', () => {
    const csv = entriesToCsv([e({ id: 'b', date: '2026-12-06', name: 'B' }), e({ id: 'a', name: 'A' })], 'ru')
    expect(csv.indexOf('"A"')).toBeLessThan(csv.indexOf('"B"'))
  })
})
