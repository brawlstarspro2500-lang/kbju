import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Food, type MealType } from '../db/db'
import { MEAL_LABEL, addEntry, toggleFavorite } from '../db/repo'
import { searchFoods } from '../lib/food'
import Sheet from '../components/Sheet'
import SearchField from '../components/SearchField'
import { Segmented } from '../components/ui'
import FoodList from '../components/FoodList'
import PortionSheet from './PortionSheet'
import FoodFormSheet from './FoodFormSheet'

type Filter = 'recent' | 'favorite' | 'all'

/** Выбор продукта для добавления в дневник. */
export default function AddFoodSheet({ date, meal, onClose }: { date: string; meal: MealType; onClose: () => void }) {
  const foods = useLiveQuery(() => db.foods.toArray(), [])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('recent')
  const [picked, setPicked] = useState<Food | null>(null)
  const [creating, setCreating] = useState(false)

  const list = useMemo(() => {
    if (!foods) return []
    if (query.trim()) return searchFoods(foods, query)
    if (filter === 'recent')
      return foods
        .filter((f) => f.lastUsedAt)
        .sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))
        .slice(0, 30)
    if (filter === 'favorite') return foods.filter((f) => f.favorite).sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    return [...foods].sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  }, [foods, query, filter])

  const emptyText = query.trim()
    ? 'Ничего не нашлось. Добавьте новый продукт.'
    : filter === 'recent'
      ? 'Здесь появятся продукты, которые вы недавно ели.'
      : filter === 'favorite'
        ? 'Нажмите ☆ у продукта, чтобы добавить его в избранное.'
        : 'Продуктов пока нет. Добавьте первый.'

  return (
    <Sheet title={MEAL_LABEL[meal]} onClose={onClose}>
      <SearchField value={query} onChange={setQuery} placeholder="Найти продукт" />
      {!query.trim() && (
        <div className="row flat">
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'recent', label: 'Недавние' },
              { value: 'favorite', label: 'Избранное' },
              { value: 'all', label: 'Все' },
            ]}
          />
        </div>
      )}
      <button className="btn wide secondary" onClick={() => setCreating(true)}>
        + Новый продукт{query.trim() ? ` «${query.trim()}»` : ''}
      </button>
      {foods && <FoodList foods={list} emptyText={emptyText} onPick={setPicked} onStar={toggleFavorite} />}

      {picked && (
        <PortionSheet
          title="Порция"
          name={picked.name}
          per100={picked}
          meal={meal}
          onClose={() => setPicked(null)}
          onSave={async (grams, m) => {
            await addEntry({
              date,
              meal: m,
              name: picked.name,
              grams,
              per100: { kcal: picked.kcal, protein: picked.protein, fat: picked.fat, carbs: picked.carbs },
              foodId: picked.id,
            })
            onClose()
          }}
        />
      )}
      {creating && (
        <FoodFormSheet
          initialName={query.trim()}
          onClose={() => setCreating(false)}
          onSaved={async (id) => {
            const f = await db.foods.get(id)
            if (f) setPicked(f)
          }}
        />
      )}
    </Sheet>
  )
}
