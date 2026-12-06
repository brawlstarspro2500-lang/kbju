import { tr } from '../i18n'
import { per100Of } from '../lib/food'
import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type MealType } from '../db/db'
import { MEAL_LABEL, addEntry, toggleDishFavorite, toggleFavorite } from '../db/repo'
import { searchFoods } from '../lib/food'
import { byName, dishItem, foodItem, type AnyItem } from '../lib/items'
import Sheet from '../components/Sheet'
import SearchField from '../components/SearchField'
import { Segmented } from '../components/ui'
import FoodList from '../components/FoodList'
import PortionSheet from './PortionSheet'
import FoodFormSheet from './FoodFormSheet'
import BarcodeFlow from './BarcodeFlow'
import PhotoSheet from './PhotoSheet'
import TextAiSheet from './TextAiSheet'

type Filter = 'recent' | 'favorite' | 'all'

/** Выбор продукта или блюда для добавления в дневник. */
export default function AddFoodSheet({ date, meal, onClose }: { date: string; meal: MealType; onClose: () => void }) {
  const foods = useLiveQuery(() => db.foods.toArray(), [])
  const dishes = useLiveQuery(() => db.dishes.toArray(), [])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('recent')
  const [picked, setPicked] = useState<AnyItem | null>(null)
  const [creating, setCreating] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [photo, setPhoto] = useState(false)
  const [textAi, setTextAi] = useState(false)

  const list = useMemo<AnyItem[]>(() => {
    if (!foods || !dishes) return []
    const all: AnyItem[] = [...foods.map(foodItem), ...dishes.map(dishItem)]
    if (query.trim()) return searchFoods(all, query)
    if (filter === 'recent')
      return all
        .filter((f) => f.lastUsedAt)
        .sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))
        .slice(0, 30)
    if (filter === 'favorite') return all.filter((f) => f.favorite).sort(byName)
    return all.sort(byName)
  }, [foods, dishes, query, filter])

  const emptyText = query.trim()
    ? tr("Ничего не нашлось. Добавьте новый продукт.")
    : filter === 'recent'
      ? tr("Здесь появятся продукты и блюда, которые вы недавно ели.")
      : filter === 'favorite'
        ? tr("Нажмите ☆, чтобы добавить в избранное.")
        : tr("Продуктов пока нет. Добавьте первый.")

  return (
    <Sheet title={MEAL_LABEL[meal]} onClose={onClose}>
      <SearchField value={query} onChange={setQuery} placeholder={tr("Найти продукт или блюдо")} />
      {!query.trim() && (
        <div className="row flat">
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'recent', label: tr("Недавние") },
              { value: 'favorite', label: tr("Избранное") },
              { value: 'all', label: tr("Все") },
            ]}
          />
        </div>
      )}
      <div className="btn-row">
        <button className="btn secondary" onClick={() => setPhoto(true)}>
          {tr("📷 Фото")}
        </button>
        <button className="btn secondary" onClick={() => setScanning(true)}>
          {tr("Штрихкод")}
        </button>
        <button className="btn secondary" onClick={() => setCreating(true)}>
          {tr("+ Продукт")}
        </button>
      </div>
      <button className="btn wide secondary" onClick={() => setTextAi(true)}>
        {tr("✍️ Описать текстом — ИИ посчитает КБЖУ")}
      </button>
      {foods && dishes && (
        <FoodList
          foods={list}
          emptyText={emptyText}
          onPick={setPicked}
          onStar={(x) => (x.kind === 'food' ? toggleFavorite(x.food) : toggleDishFavorite(x.dish))}
        />
      )}

      {picked && (
        <PortionSheet
          title={tr("Порция")}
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
              per100: per100Of(picked),
              ...(picked.kind === 'food' ? { foodId: picked.id } : { dishId: picked.id }),
            })
            onClose()
          }}
        />
      )}
      {textAi && <TextAiSheet date={date} meal={meal} onClose={() => setTextAi(false)} onDone={onClose} />}
      {photo && <PhotoSheet date={date} meal={meal} onClose={() => setPhoto(false)} onDone={onClose} />}
      {scanning && <BarcodeFlow onClose={() => setScanning(false)} onFood={(f) => setPicked(foodItem(f))} />}
      {creating && (
        <FoodFormSheet
          initialName={query.trim()}
          onClose={() => setCreating(false)}
          onSaved={async (id) => {
            const f = await db.foods.get(id)
            if (f) setPicked(foodItem(f))
          }}
        />
      )}
    </Sheet>
  )
}
