import { tr } from '../i18n'
import type { Features, MealType } from '../db/db'

export interface Reminder {
  id: string
  text: string
}

/** Когда приём пищи считается «пропущенным», если в нём ничего нет. */
const MEAL_DEADLINES: { meal: MealType; hour: number; text: string }[] = [
  { meal: 'breakfast', hour: 11, text: tr("Не забудьте записать завтрак") },
  { meal: 'lunch', hour: 16, text: tr("Не забудьте записать обед") },
  { meal: 'dinner', hour: 21, text: tr("Не забудьте записать ужин") },
]

/** Сколько воды «должно» быть выпито к этому часу: равномерно с 8:00 до 22:00. */
export function waterPace(goalMl: number, now: Date): number {
  const h = now.getHours() + now.getMinutes() / 60
  const k = Math.min(1, Math.max(0, (h - 8) / 14))
  return Math.round(goalMl * k)
}

/**
 * Какие напоминания показать сейчас. Напоминания работают только внутри приложения:
 * iPhone не даёт сайтам без своего сервера присылать уведомления по расписанию.
 */
export function dueReminders(args: {
  now: Date
  features: Features
  mealsLogged: Set<MealType>
  waterMl: number
  dismissed: Record<string, string>
  today: string
}): Reminder[] {
  const { now, features, mealsLogged, waterMl, dismissed, today } = args
  const out: Reminder[] = []
  if (features.reminders.meals) {
    // Только самый свежий пропущенный приём — чтобы не засыпать экран плашками.
    const missed = MEAL_DEADLINES.filter((m) => now.getHours() >= m.hour && !mealsLogged.has(m.meal)).pop()
    if (missed) out.push({ id: 'meal-' + missed.meal, text: missed.text })
  }
  if (features.water && features.reminders.water) {
    const pace = waterPace(features.waterGoalMl, now)
    if (pace - waterMl >= 500 && waterMl < features.waterGoalMl)
      out.push({ id: 'water', text: tr('Выпейте воды: сегодня {w} из {g} мл, к этому времени хорошо бы около {p} мл', { w: waterMl, g: features.waterGoalMl, p: pace }) })
  }
  return out.filter((r) => dismissed[r.id] !== today)
}
