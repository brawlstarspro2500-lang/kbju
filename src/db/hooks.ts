import { useLiveQuery } from 'dexie-react-hooks'
import { db, type SettingsMap } from './db'

/** Значение настройки, которое само обновляется при изменении. undefined — ещё грузится, null — не задано. */
export function useSetting<K extends keyof SettingsMap>(key: K): SettingsMap[K] | null | undefined {
  return useLiveQuery(async () => {
    const row = await db.settings.get(key)
    return (row?.value as SettingsMap[K] | undefined) ?? null
  }, [key])
}
