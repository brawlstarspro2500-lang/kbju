import { describe, expect, it } from 'vitest'
import { bmr, calcTargets, tdee, validateBody, type BodyParams } from './nutrition'

const man: BodyParams = { sex: 'male', age: 30, heightCm: 180, weightKg: 80, activity: 'moderate', goal: 'maintain' }
const woman: BodyParams = { sex: 'female', age: 25, heightCm: 165, weightKg: 60, activity: 'light', goal: 'maintain' }

describe('формула Миффлина — Сан Жеора', () => {
  it('мужчина: 10·80 + 6,25·180 − 5·30 + 5 = 1780', () => {
    expect(bmr(man)).toBe(1780)
  })
  it('женщина: 10·60 + 6,25·165 − 5·25 − 161 = 1345,25', () => {
    expect(bmr(woman)).toBeCloseTo(1345.25, 5)
  })
  it('учитывает активность', () => {
    expect(tdee(man)).toBeCloseTo(1780 * 1.55, 5)
    expect(tdee(woman)).toBeCloseTo(1345.25 * 1.375, 5)
  })
})

describe('норма КБЖУ', () => {
  it('мужчина, держать вес', () => {
    // 1780·1,55 = 2759 → 2760 ккал; белок 1,6·80 = 128; жир 2760·0,3/9 = 92; углеводы (2760−512−828)/4 = 355
    expect(calcTargets(man)).toEqual({ kcal: 2760, protein: 128, fat: 92, carbs: 355 })
  })
  it('мужчина, похудеть: −15 %', () => {
    // 2759·0,85 = 2345,15 → 2350; белок 144; жир 78; углеводы (2350−576−702)/4 = 268
    expect(calcTargets({ ...man, goal: 'lose' })).toEqual({ kcal: 2350, protein: 144, fat: 78, carbs: 268 })
  })
  it('женщина, набрать: +10 %', () => {
    // 1345,25·1,375 = 1849,7; ·1,1 = 2034,7 → 2030; белок 108; жир 68 (67,67); углеводы (2030−432−612)/4 = 246,5 → 247
    expect(calcTargets({ ...woman, goal: 'gain' })).toEqual({ kcal: 2030, protein: 108, fat: 68, carbs: 247 })
  })
  it('калории кратны 10, БЖУ — целые', () => {
    const t = calcTargets(woman)
    expect(t.kcal % 10).toBe(0)
    for (const v of [t.protein, t.fat, t.carbs]) expect(Number.isInteger(v)).toBe(true)
  })
  it('при похудении не ниже безопасного минимума', () => {
    const tiny: BodyParams = { sex: 'female', age: 70, heightCm: 150, weightKg: 42, activity: 'minimal', goal: 'lose' }
    expect(calcTargets(tiny).kcal).toBe(1200)
  })
  it('углеводы не уходят в минус', () => {
    const heavy: BodyParams = { sex: 'female', age: 60, heightCm: 150, weightKg: 200, activity: 'minimal', goal: 'lose' }
    expect(calcTargets(heavy).carbs).toBeGreaterThanOrEqual(0)
  })
  it('сумма калорий из БЖУ близка к норме', () => {
    const t = calcTargets(man)
    expect(Math.abs(t.protein * 4 + t.fat * 9 + t.carbs * 4 - t.kcal)).toBeLessThan(10)
  })
})

describe('проверка ввода', () => {
  it('принимает нормальные значения', () => expect(validateBody(man)).toBeNull())
  it('ругается на возраст', () => expect(validateBody({ ...man, age: 5 })).toMatch(/Возраст/))
  it('ругается на пустой вес', () => expect(validateBody({ ...man, weightKg: undefined })).toMatch(/Вес/))
})
