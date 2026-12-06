// Все изменения данных — здесь. Экраны вызывают эти функции, а не работают с базой напрямую.
import { tr } from '../i18n'
import { DEFAULT_FEATURES, db, newId, nextStamp, type Features, type WaterRecord, type Dish, type DishIngredient, type Entry, type Food, type MealType, type Profile } from './db'
import type { Per100 } from '../lib/food'

export const MEALS: { id: MealType; label: string }[] = [
  { id: 'breakfast', label: tr("Завтрак") },
  { id: 'lunch', label: tr("Обед") },
  { id: 'dinner', label: tr("Ужин") },
  { id: 'snack', label: tr("Перекусы") },
]

export const MEAL_LABEL: Record<MealType, string> = Object.fromEntries(MEALS.map((m) => [m.id, m.label])) as Record<
  MealType,
  string
>

/** Приём пищи по времени суток — для кнопки «Сфотографировать еду». Его можно поменять на экране проверки. */
export function mealByTime(d = new Date()): MealType {
  const h = d.getHours()
  if (h >= 4 && h < 11) return 'breakfast'
  if (h >= 11 && h < 16) return 'lunch'
  if (h >= 16 && h < 21) return 'dinner'
  return 'snack'
}

// ---------- Записи дневника ----------

export interface NewEntry {
  date: string
  meal: MealType
  name: string
  grams: number
  per100: Per100
  foodId?: string
  dishId?: string
  approx?: boolean
  ingredients?: { name: string; grams: number }[]
  photo?: string
  demo?: boolean
}

export async function addEntry(e: NewEntry): Promise<string> {
  const id = newId()
  const now = nextStamp()
  await db.transaction('rw', db.entries, db.foods, db.dishes, async () => {
    await db.entries.add({ ...e, id, createdAt: now })
    if (e.foodId) await db.foods.update(e.foodId, { lastUsedAt: now })
    if (e.dishId) await db.dishes.update(e.dishId, { lastUsedAt: now })
  })
  return id
}

/** Несколько записей сразу: либо все сохранятся, либо ни одной. */
export async function addEntries(list: NewEntry[]) {
  await db.transaction('rw', db.entries, db.foods, db.dishes, async () => {
    for (const e of list) await addEntry(e)
  })
}

export async function updateEntry(id: string, changes: Partial<Pick<Entry, 'grams' | 'meal' | 'date' | 'name'>>) {
  await db.entries.update(id, changes)
}

export async function deleteEntry(id: string) {
  await db.entries.delete(id)
}

export async function entriesForDate(date: string): Promise<Entry[]> {
  const list = await db.entries.where('date').equals(date).toArray()
  return list.sort((a, b) => a.createdAt - b.createdAt)
}

/** Скопировать приём пищи с одного дня на другой («как вчера»). Возвращает число добавленных записей. */
export async function copyMeal(fromDate: string, toDate: string, meal: MealType): Promise<number> {
  return db.transaction('rw', db.entries, async () => {
    // Защита от двойного нажатия: если в этом приёме пищи уже что-то есть — не копируем.
    if ((await db.entries.where('[date+meal]').equals([toDate, meal]).count()) > 0) return 0
    const src = await db.entries.where('[date+meal]').equals([fromDate, meal]).toArray()
    src.sort((a, b) => a.createdAt - b.createdAt)
    const copies: Entry[] = src.map((e) => ({ ...e, id: newId(), date: toDate, createdAt: nextStamp() }))
    await db.entries.bulkAdd(copies)
    return copies.length
  })
}

// ---------- Продукты ----------

export interface FoodInput extends Per100 {
  name: string
  brand?: string
  barcode?: string
  source?: Food['source']
}

export async function createFood(f: FoodInput): Promise<string> {
  const id = newId()
  await db.foods.add({ ...f, name: f.name.trim(), brand: f.brand?.trim() || undefined, id, createdAt: Date.now() })
  return id
}

export async function updateFood(id: string, f: Partial<FoodInput>) {
  await db.foods.update(id, { ...f, ...(f.name !== undefined ? { name: f.name.trim() } : {}) })
}

/** Удаление продукта. Уже записанные в дневник порции не меняются — у них своя копия КБЖУ. */
export async function deleteFood(id: string) {
  await db.foods.delete(id)
}

export async function toggleFavorite(food: Food) {
  await db.foods.update(food.id, { favorite: food.favorite ? 0 : 1 })
}

// ---------- Блюда ----------


export interface DishInput {
  name: string
  ingredients: DishIngredient[]
  cookedWeight?: number
}

export async function createDish(d: DishInput): Promise<string> {
  const id = newId()
  await db.dishes.add({ ...d, name: d.name.trim(), id, createdAt: Date.now() })
  return id
}

export async function updateDish(id: string, d: DishInput) {
  await db.dishes.update(id, { ...d, name: d.name.trim(), cookedWeight: d.cookedWeight })
}

export async function deleteDish(id: string) {
  await db.dishes.delete(id)
}

export async function toggleDishFavorite(dish: Dish) {
  await db.dishes.update(dish.id, { favorite: dish.favorite ? 0 : 1 })
}

// ---------- Вес ----------

/**
 * Записать вес на дату (одна запись на день). Если это самая свежая запись —
 * вес в профиле тоже обновляется, и норма пересчитывается.
 */
export async function setWeight(date: string, weightKg: number) {
  await db.transaction('rw', db.weights, db.settings, async () => {
    const existing = await db.weights.where('date').equals(date).first()
    if (existing) await db.weights.update(existing.id, { weightKg })
    else await db.weights.add({ id: newId(), date, weightKg })
    const latest = await db.weights.orderBy('date').last()
    if (latest && latest.date === date) {
      const row = await db.settings.get('profile')
      const profile = row?.value as Profile | undefined
      if (profile) await db.settings.put({ key: 'profile', value: { ...profile, weightKg, updatedAt: Date.now() } })
    }
  })
}

/** Удалить запись веса. Если удалена самая свежая — в профиль ставится вес из новой самой свежей записи. */
export async function deleteWeight(id: string) {
  await db.transaction('rw', db.weights, db.settings, async () => {
    const latestBefore = await db.weights.orderBy('date').last()
    await db.weights.delete(id)
    if (latestBefore?.id !== id) return
    const latest = await db.weights.orderBy('date').last()
    const row = await db.settings.get('profile')
    const profile = row?.value as Profile | undefined
    if (latest && profile) await db.settings.put({ key: 'profile', value: { ...profile, weightKg: latest.weightKg, updatedAt: Date.now() } })
  })
}

// ---------- Вода и дополнительные функции ----------


export async function getFeatures(): Promise<Features> {
  const row = await db.settings.get('features')
  return mergeFeatures(row?.value)
}

/** Безопасно дополняет сохранённые настройки значениями по умолчанию (всё выключено). */
export function mergeFeatures(v: unknown): Features {
  const f = (v && typeof v === 'object' ? v : {}) as Partial<Features>
  const goal = typeof f.waterGoalMl === 'number' && f.waterGoalMl >= 500 && f.waterGoalMl <= 6000 ? f.waterGoalMl : DEFAULT_FEATURES.waterGoalMl
  return {
    water: f.water === true,
    waterGoalMl: goal,
    reminders: { meals: f.reminders?.meals === true, water: f.reminders?.water === true },
  }
}

export async function addWater(date: string, ml: number): Promise<string> {
  const id = newId()
  await db.water.add({ id, date, ml, createdAt: nextStamp() })
  return id
}

/** Отменить последнюю запись воды за день (на случай случайного нажатия). */
export async function undoLastWater(date: string): Promise<WaterRecord | undefined> {
  const list = await db.water.where('date').equals(date).sortBy('createdAt')
  const last = list[list.length - 1]
  if (last) await db.water.delete(last.id)
  return last
}

export function sumWater(list: { ml: number }[]): number {
  return list.reduce((s, w) => s + w.ml, 0)
}
