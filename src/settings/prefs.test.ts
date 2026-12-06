import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, mergePrefs } from './prefs'

describe('настройки', () => {
  it('по умолчанию: нормы и оценка включены, калории видны, доступа к дневнику нет', () => {
    expect(mergePrefs(undefined)).toEqual(DEFAULT_PREFS)
    expect(DEFAULT_PREFS).toMatchObject({ showTargets: true, showScore: true, hideCalories: false, diaryAccess: false, saveThumbnails: false, aiProvider: 'gemini', lang: 'ru' })
  })
  it('повреждённые значения заменяются на значения по умолчанию', () => {
    const p = mergePrefs({ lang: 'de', motion: 1, showTargets: 'нет', aiProvider: 'x', photoConsent: { gemini: true, evil: true, claude: 'yes' } })
    expect(p.lang).toBe('ru')
    expect(p.motion).toBe('system')
    expect(p.showTargets).toBe(true)
    expect(p.aiProvider).toBe('gemini')
    expect(p.photoConsent).toEqual({ gemini: true })
  })
  it('сохранённые значения сохраняются', () => {
    expect(mergePrefs({ lang: 'en', hideCalories: true, energyUnit: 'kj', aiProvider: 'claude' })).toMatchObject({ lang: 'en', hideCalories: true, energyUnit: 'kj', aiProvider: 'claude' })
  })
})
