import { tr } from '../i18n'
import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Food } from '../db/db'
import { searchFoods } from '../lib/food'
import { byName } from '../lib/items'
import Sheet from '../components/Sheet'
import SearchField from '../components/SearchField'
import FoodList from '../components/FoodList'
import PortionSheet from './PortionSheet'
import FoodFormSheet from './FoodFormSheet'

/** Выбор продукта и веса — для ингредиентов блюда. */
export default function PickFoodSheet({ onClose, onPicked }: { onClose: () => void; onPicked: (food: Food, grams: number) => void }) {
  const foods = useLiveQuery(() => db.foods.toArray(), [])
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Food | null>(null)
  const [creating, setCreating] = useState(false)
  const list = useMemo(() => (foods ? (query.trim() ? searchFoods(foods, query) : [...foods].sort(byName)) : []), [foods, query])

  return (
    <Sheet title={tr("Ингредиент")} onClose={onClose}>
      <SearchField value={query} onChange={setQuery} placeholder={tr("Найти продукт")} />
      <button className="btn wide secondary" onClick={() => setCreating(true)}>
        {tr("+ Новый продукт")}{query.trim() ? ` «${query.trim()}»` : ''}
      </button>
      {foods && <FoodList foods={list} emptyText={tr("Ничего не нашлось. Добавьте новый продукт.")} onPick={setPicked} />}
      {picked && (
        <PortionSheet
          title={tr("Сколько граммов")}
          name={picked.name}
          per100={picked}
          saveLabel={tr("Добавить")}
          onClose={() => setPicked(null)}
          onSave={(grams) => {
            onPicked(picked, grams)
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
