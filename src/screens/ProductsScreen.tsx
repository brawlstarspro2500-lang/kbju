import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Food } from '../db/db'
import { toggleFavorite } from '../db/repo'
import { searchFoods } from '../lib/food'
import SearchField from '../components/SearchField'
import FoodList from '../components/FoodList'
import { Segmented } from '../components/ui'
import FoodFormSheet from './FoodFormSheet'

type Filter = 'all' | 'favorite'

export default function ProductsScreen() {
  const foods = useLiveQuery(() => db.foods.toArray(), [])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<Food | null>(null)
  const [creating, setCreating] = useState(false)

  const list = useMemo(() => {
    if (!foods) return []
    const base = filter === 'favorite' ? foods.filter((f) => f.favorite) : foods
    return query.trim() ? searchFoods(base, query) : [...base].sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  }, [foods, query, filter])

  return (
    <>
      <header className="large-title with-action">
        Продукты
        <button className="round-btn" onClick={() => setCreating(true)} aria-label="Новый продукт">
          +
        </button>
      </header>
      <SearchField value={query} onChange={setQuery} placeholder="Найти продукт" />
      <div className="row flat">
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `Все${foods ? ' · ' + foods.length : ''}` },
            { value: 'favorite', label: 'Избранное' },
          ]}
        />
      </div>
      {foods && (
        <FoodList
          foods={list}
          emptyText={
            query.trim()
              ? 'Ничего не нашлось.'
              : filter === 'favorite'
                ? 'Нажмите ☆ у продукта, чтобы добавить его в избранное.'
                : 'Здесь будут ваши продукты. Нажмите «+», чтобы добавить первый.'
          }
          onPick={setEditing}
          onStar={toggleFavorite}
        />
      )}
      {editing && <FoodFormSheet food={editing} onClose={() => setEditing(null)} />}
      {creating && <FoodFormSheet initialName={query.trim()} onClose={() => setCreating(false)} />}
    </>
  )
}
