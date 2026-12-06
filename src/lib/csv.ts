import type { Entry } from '../db/db'
import { macrosFor } from './food'

/** Поле CSV в кавычках; кавычки внутри удваиваются. Формулы Excel (=,+,-,@ в начале) обезвреживаются. */
export function csvField(v: unknown): string {
  let s = v === undefined || v === null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return '"' + s.replace(/"/g, '""') + '"'
}

const MEAL_RU: Record<string, string> = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' }
const MEAL_EN: Record<string, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' }

/**
 * Дневник в CSV для Excel/Numbers. BOM — чтобы кириллица открылась правильно.
 * Разделитель: «;» для русского Excel (он ждёт именно его), «,» для английского.
 */
export function entriesToCsv(entries: Entry[], lang: 'ru' | 'en' = 'ru'): string {
  const sep = lang === 'ru' ? ';' : ','
  const dec = (n: number, d = 1) => {
    const s = (Math.round(n * 10 ** d) / 10 ** d).toString()
    return lang === 'ru' ? s.replace('.', ',') : s
  }
  const head =
    lang === 'ru'
      ? ['Дата', 'Приём пищи', 'Название', 'Граммы', 'Ккал', 'Белки, г', 'Жиры, г', 'Углеводы, г', 'Клетчатка, г', 'Примерно (ИИ)', 'Демо']
      : ['Date', 'Meal', 'Name', 'Grams', 'Kcal', 'Protein, g', 'Fat, g', 'Carbs, g', 'Fiber, g', 'Approx (AI)', 'Demo']
  const rows = [...entries]
    .sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1))
    .map((e) => {
      const m = macrosFor(e.per100, e.grams)
      return [
        e.date,
        (lang === 'ru' ? MEAL_RU : MEAL_EN)[e.meal] ?? e.meal,
        e.name,
        dec(e.grams, 0),
        dec(m.kcal, 0),
        dec(m.protein),
        dec(m.fat),
        dec(m.carbs),
        dec(m.fiber ?? 0),
        e.approx ? (lang === 'ru' ? 'да' : 'yes') : '',
        e.demo ? (lang === 'ru' ? 'да' : 'yes') : '',
      ]
        .map(csvField)
        .join(sep)
    })
  return '﻿' + [head.map(csvField).join(sep), ...rows].join('\r\n') + '\r\n'
}
