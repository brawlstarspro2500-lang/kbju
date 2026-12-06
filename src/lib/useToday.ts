import { useEffect, useState } from 'react'
import { todayStr } from './date'

/**
 * «Сегодня», которое само обновляется: приложение на iPhone может днями «спать» в памяти.
 * tick растёт при каждом возвращении в приложение и раз в минуту — чтобы пересчитывать напоминания.
 */
export function useToday(): { today: string; tick: number } {
  const [state, setState] = useState(() => ({ today: todayStr(), tick: 0 }))
  useEffect(() => {
    const wake = () => setState((s) => ({ today: todayStr(), tick: s.tick + 1 }))
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('focus', wake)
    const timer = setInterval(wake, 60_000)
    return () => {
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('focus', wake)
      clearInterval(timer)
    }
  }, [])
  return state
}
