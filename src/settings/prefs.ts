// Настройки отображения и поведения приложения (не секретные). Хранятся в базе на телефоне.
import { useLiveQuery } from 'dexie-react-hooks'
import { db, setSetting } from '../db/db'

export type Lang = 'ru' | 'en'
export type Motion = 'system' | 'reduced' | 'full'
export type EnergyUnit = 'kcal' | 'kj'
export type MassUnit = 'g' | 'oz'
export type ProviderId = 'gemini' | 'claude' | 'openai' | 'demo'

export interface Prefs {
  lang: Lang
  motion: Motion
  /** Показывать норму калорий/БЖУ и «осталось». */
  showTargets: boolean
  /** Оценка дня 1–100 от ИИ. */
  showScore: boolean
  /** Скрывать калории (показывать только БЖУ и клетчатку). */
  hideCalories: boolean
  energyUnit: EnergyUnit
  massUnit: MassUnit
  aiProvider: ProviderId
  /** Разрешить помощнику читать дневник (записи дня/недели). По умолчанию — нет. */
  diaryAccess: boolean
  /** Провайдеры, которым пользователь разрешил отправлять фото. */
  photoConsent: Partial<Record<ProviderId, boolean>>
  /** Сохранять миниатюры фото еды в записях (место на телефоне). */
  saveThumbnails: boolean
  /** Тактильная отдача, где поддерживается. */
  haptics: boolean
  /** Включать миниатюры фото в резервную копию (файл станет больше). */
  backupPhotos: boolean
}

export const DEFAULT_PREFS: Prefs = {
  lang: 'ru',
  motion: 'system',
  showTargets: true,
  showScore: true,
  hideCalories: false,
  energyUnit: 'kcal',
  massUnit: 'g',
  aiProvider: 'gemini',
  diaryAccess: false,
  photoConsent: {},
  saveThumbnails: false,
  haptics: true,
  backupPhotos: false,
}

const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def)
const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def)

/** Сохранённые настройки + значения по умолчанию для всего, чего нет или что повреждено. */
export function mergePrefs(v: unknown): Prefs {
  const p = (v && typeof v === 'object' ? v : {}) as Partial<Prefs>
  const providers = ['gemini', 'claude', 'openai', 'demo'] as const
  const consent: Prefs['photoConsent'] = {}
  if (p.photoConsent && typeof p.photoConsent === 'object')
    for (const id of providers) if ((p.photoConsent as Record<string, unknown>)[id] === true) consent[id] = true
  return {
    lang: oneOf(p.lang, ['ru', 'en'] as const, DEFAULT_PREFS.lang),
    motion: oneOf(p.motion, ['system', 'reduced', 'full'] as const, DEFAULT_PREFS.motion),
    showTargets: bool(p.showTargets, DEFAULT_PREFS.showTargets),
    showScore: bool(p.showScore, DEFAULT_PREFS.showScore),
    hideCalories: bool(p.hideCalories, DEFAULT_PREFS.hideCalories),
    energyUnit: oneOf(p.energyUnit, ['kcal', 'kj'] as const, DEFAULT_PREFS.energyUnit),
    massUnit: oneOf(p.massUnit, ['g', 'oz'] as const, DEFAULT_PREFS.massUnit),
    aiProvider: oneOf(p.aiProvider, providers, DEFAULT_PREFS.aiProvider),
    diaryAccess: bool(p.diaryAccess, DEFAULT_PREFS.diaryAccess),
    photoConsent: consent,
    saveThumbnails: bool(p.saveThumbnails, DEFAULT_PREFS.saveThumbnails),
    haptics: bool(p.haptics, DEFAULT_PREFS.haptics),
    backupPhotos: bool(p.backupPhotos, DEFAULT_PREFS.backupPhotos),
  }
}

export async function getPrefs(): Promise<Prefs> {
  return mergePrefs((await db.settings.get('prefs'))?.value)
}

export async function setPrefs(patch: Partial<Prefs>) {
  const cur = await getPrefs()
  await setSetting('prefs', mergePrefs({ ...cur, ...patch }))
}

/** Текущие настройки; пока грузятся — значения по умолчанию (интерфейс не мигает). */
export function usePrefs(): Prefs {
  return useLiveQuery(getPrefs, []) ?? DEFAULT_PREFS
}
