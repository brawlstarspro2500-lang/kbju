import { describe, expect, it } from 'vitest'
import { entriesHash, parseScore, scoreLabel, scorePrompt } from './score'

describe('оценка дня', () => {
  it('нормальный ответ', () => {
    expect(parseScore({ score: 78, summary: ' Неплохо. ', tips: ['Больше овощей', ''] })).toEqual({ score: 78, summary: 'Неплохо.', tips: ['Больше овощей'] })
  })
  it('за пределами 1–100 — обрезается, дробь округляется, строка-число принимается', () => {
    expect(parseScore({ score: 140, summary: '', tips: [] }).score).toBe(100)
    expect(parseScore({ score: -5, summary: '', tips: [] }).score).toBe(1)
    expect(parseScore({ score: '64.6', summary: '', tips: [] }).score).toBe(65)
  })
  it('нет оценки — ошибка', () => {
    expect(() => parseScore({ summary: 'x' })).toThrow(/оценку/)
    expect(() => parseScore(null)).toThrow()
  })
  it('не больше трёх советов', () => {
    expect(parseScore({ score: 50, summary: '', tips: ['a', 'b', 'c', 'd', 5] }).tips).toEqual(['a', 'b', 'c'])
  })
  it('отпечаток меняется, если поменялись записи', () => {
    const a = entriesHash([{ name: 'Суп', grams: 300 }, { name: 'Хлеб', grams: 40 }])
    expect(entriesHash([{ name: 'Хлеб', grams: 40 }, { name: 'Суп', grams: 300 }])).toBe(a) // порядок не важен
    expect(entriesHash([{ name: 'Суп', grams: 350 }, { name: 'Хлеб', grams: 40 }])).not.toBe(a)
  })
  it('подписи', () => {
    expect([scoreLabel(95), scoreLabel(75), scoreLabel(55), scoreLabel(20)]).toEqual(['Отлично', 'Хорошо', 'Средне', 'Есть над чем поработать'])
  })
  it('текст для ИИ содержит еду, норму и пометку про незаконченный день', () => {
    const t = scorePrompt({
      date: '2026-12-05',
      isToday: true,
      goal: 'lose',
      targets: { kcal: 2000, protein: 120, fat: 60, carbs: 220 },
      totals: { kcal: 900, protein: 40, fat: 30, carbs: 100 },
      items: [{ meal: 'Обед', name: 'Борщ', grams: 300, kcal: 150 }],
    })
    expect(t).toMatch(/Борщ, 300 г/)
    expect(t).toMatch(/похудеть/)
    expect(t).toMatch(/не закончился/)
  })
})
