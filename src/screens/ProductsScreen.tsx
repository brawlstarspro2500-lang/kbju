import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Dish, type Food } from '../db/db'
import { toggleDishFavorite, toggleFavorite } from '../db/repo'
import { searchFoods } from '../lib/food'
import { byName, dishItem, foodItem, type AnyItem } from '../lib/items'
import SearchField from '../components/SearchField'
import FoodList from '../components/FoodList'
import { Segmented } from '../components/ui'
import FoodFormSheet from './FoodFormSheet'
import DishFormSheet from './DishFormSheet'
import BarcodeFlow from './BarcodeFlow'

type Filter = 'foods' | 'dishes' | 'favorite'

export default function ProductsScreen({ embedded = false }: { embedded?: boolean }) {
  const foods = useLiveQuery(() => db.foods.toArray(), [])
  const dishes = useLiveQuery(() => db.dishes.toArray(), [])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('foods')
  const [editFood, setEditFood] = useState<Food | null>(null)
  const [editDish, setEditDish] = useState<Dish | null>(null)
  const [creating, setCreating] = useState<'food' | 'dish' | null>(null)
  const [scanning, setScanning] = useState(false)

  const list = useMemo<AnyItem[]>(() => {
    if (!foods || !dishes) return []
    const fi = foods.map(foodItem)
    const di = dishes.map(dishItem)
    const base: AnyItem[] = filter === 'foods' ? fi : filter === 'dishes' ? di : [...fi, ...di].filter((x) => x.favorite)
    return query.trim() ? searchFoods(base, query) : [...base].sort(byName)
  }, [foods, dishes, query, filter])

  const pick = (x: AnyItem) => (x.kind === 'food' ? setEditFood(x.food) : setEditDish(x.dish))
  const star = (x: AnyItem) => (x.kind === 'food' ? toggleFavorite(x.food) : toggleDishFavorite(x.dish))

  return (
    <>
      <header className={embedded ? 'sub-head' : 'large-title with-action'}>
        {embedded ? <span className="muted small">Продукты и блюда на 100 г</span> : 'Продукты'}
        <button
          className="round-btn"
          onClick={() => setCreating(filter === 'dishes' ? 'dish' : 'food')}
          aria-label={filter === 'dishes' ? 'Новое блюдо' : 'Новый продукт'}
        >
          +
        </button>
      </header>
      <SearchField value={query} onChange={setQuery} placeholder={filter === 'dishes' ? 'Найти блюдо' : 'Найти продукт'} />
      <div className="row flat">
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'foods', label: 'Продукты' },
            { value: 'dishes', label: 'Блюда' },
            { value: 'favorite', label: 'Избранное' },
          ]}
        />
      </div>
      {filter === 'foods' && (
        <button className="btn wide secondary" onClick={() => setScanning(true)}>
          ▥ Добавить по штрихкоду
        </button>
      )}
      {filter === 'dishes' && (
        <button className="btn wide secondary" onClick={() => setCreating('dish')}>
          + Новое блюдо из ингредиентов
        </button>
      )}
      {foods && dishes && (
        <FoodList
          foods={list}
          emptyText={
            query.trim()
              ? 'Ничего не нашлось.'
              : filter === 'favorite'
                ? 'Нажмите ☆ у продукта или блюда, чтобы добавить в избранное.'
                : filter === 'dishes'
                  ? 'Соберите блюдо из продуктов — например, суп или плов, — и добавляйте его в дневник одной строкой.'
                  : 'Здесь будут ваши продукты. Нажмите «+», чтобы добавить первый.'
          }
          onPick={pick}
          onStar={star}
        />
      )}
      {scanning && <BarcodeFlow onClose={() => setScanning(false)} onFood={() => setFilter('foods')} />}
      {editFood && <FoodFormSheet food={editFood} onClose={() => setEditFood(null)} />}
      {editDish && <DishFormSheet dish={editDish} onClose={() => setEditDish(null)} />}
      {creating === 'food' && <FoodFormSheet initialName={query.trim()} onClose={() => setCreating(null)} />}
      {creating === 'dish' && <DishFormSheet onClose={() => setCreating(null)} />}
    </>
  )
}
