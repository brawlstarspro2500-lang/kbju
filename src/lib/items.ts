import type { Dish, Food } from '../db/db'
import type { ListItem } from '../components/FoodList'
import { dishPer100 } from './dish'

export type FoodItem = ListItem & { kind: 'food'; food: Food }
export type DishItem = ListItem & { kind: 'dish'; dish: Dish }
export type AnyItem = FoodItem | DishItem

export function foodItem(f: Food): FoodItem {
  return { ...f, kind: 'food', food: f }
}

export function dishItem(d: Dish): DishItem {
  const p = dishPer100(d.ingredients, d.cookedWeight)
  return { id: d.id, name: d.name, favorite: d.favorite, lastUsedAt: d.lastUsedAt, ...p, kind: 'dish', dish: d }
}

export function byName(a: { name: string }, b: { name: string }) {
  return a.name.localeCompare(b.name, 'ru')
}
