import { useState } from 'react'
import type { Dish, DishIngredient } from '../db/db'
import { createDish, deleteDish, updateDish } from '../db/repo'
import { dishPer100, dishTotal, rawWeight } from '../lib/dish'
import { macrosFor } from '../lib/food'
import { fmt, parseNum } from '../lib/num'
import Sheet from '../components/Sheet'
import TextRow from '../components/TextRow'
import { NumberRow, Section } from '../components/ui'
import PickFoodSheet from './PickFoodSheet'
import PortionSheet from './PortionSheet'

/** Своё блюдо из ингредиентов. КБЖУ на 100 г считается по весу готового блюда. */
export default function DishFormSheet({ dish, onClose }: { dish?: Dish; onClose: () => void }) {
  const [name, setName] = useState(dish?.name ?? '')
  const [ings, setIngs] = useState<DishIngredient[]>(dish?.ingredients ?? [])
  const [cooked, setCooked] = useState(dish?.cookedWeight ? String(dish.cookedWeight).replace('.', ',') : '')
  const [picking, setPicking] = useState(false)
  const [editIdx, setEditIdx] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cookedNum = parseNum(cooked)
  const raw = rawWeight(ings)
  const total = dishTotal(ings)
  const per100 = dishPer100(ings, cookedNum ?? undefined)

  async function save() {
    if (!name.trim()) return setError('Введите название блюда')
    if (ings.length === 0) return setError('Добавьте хотя бы один ингредиент')
    if (cooked.trim() && (cookedNum === null || cookedNum <= 0 || cookedNum > 50000))
      return setError('Вес готового блюда — число больше нуля (или оставьте поле пустым)')
    const data = { name, ingredients: ings, cookedWeight: cookedNum ?? undefined }
    try {
      if (dish) await updateDish(dish.id, data)
      else await createDish(data)
      onClose()
    } catch {
      setError('Не удалось сохранить блюдо. Попробуйте ещё раз.')
    }
  }

  async function remove() {
    if (!dish) return
    if (!confirm(`Удалить блюдо «${dish.name}»? Уже записанные в дневник порции останутся.`)) return
    await deleteDish(dish.id)
    onClose()
  }

  return (
    <Sheet title={dish ? 'Блюдо' : 'Новое блюдо'} onClose={onClose} action={{ label: 'Готово', onClick: save }}>
      <Section>
        <TextRow label="Название" value={name} onChange={setName} placeholder="Например, плов" autoFocus={!dish} />
      </Section>

      <Section title={`Ингредиенты${ings.length ? ` · ${fmt(raw)} г` : ''}`}>
        {ings.map((i, idx) => (
          <button key={idx} className="row item entry" onClick={() => setEditIdx(idx)}>
            <span className="item-main">
              <span className="item-name">{i.name}</span>
              <span className="item-sub">{fmt(i.grams)} г</span>
            </span>
            <span className="entry-kcal">{fmt(macrosFor(i.per100, i.grams).kcal)}</span>
          </button>
        ))}
        <div className="row">
          <button className="link add" onClick={() => setPicking(true)}>
            + Добавить ингредиент
          </button>
        </div>
      </Section>

      <Section
        title="Готовое блюдо"
        footer="Взвесьте готовое блюдо без посуды. При варке вес растёт (крупа впитывает воду), при жарке и запекании — падает. Если не взвешивали, оставьте пустым — посчитаем по сумме ингредиентов."
      >
        <NumberRow label="Вес готового" value={cooked} onChange={setCooked} unit="г" placeholder={raw ? fmt(raw) : '0'} />
      </Section>

      {ings.length > 0 && (
        <div className="card">
          <div className="kv">
            <span className="muted">Всё блюдо</span>
            <span>
              {fmt(total.kcal)} ккал · Б {fmt(total.protein)} · Ж {fmt(total.fat)} · У {fmt(total.carbs)}
            </span>
          </div>
          <div className="kv strong">
            <span>На 100 г готового</span>
            <span>
              {fmt(per100.kcal)} ккал · Б {fmt(per100.protein, 1)} · Ж {fmt(per100.fat, 1)} · У {fmt(per100.carbs, 1)}
            </span>
          </div>
        </div>
      )}

      {error && <p className="error-text">{error}</p>}
      <div className="actions">
        <button className="btn wide" onClick={save}>
          Сохранить блюдо
        </button>
        {dish && (
          <button className="btn wide danger-plain" onClick={remove}>
            Удалить блюдо
          </button>
        )}
      </div>

      {picking && (
        <PickFoodSheet
          onClose={() => setPicking(false)}
          onPicked={(f, grams) =>
            setIngs((prev) => [
              ...prev,
              { foodId: f.id, name: f.name, grams, per100: { kcal: f.kcal, protein: f.protein, fat: f.fat, carbs: f.carbs } },
            ])
          }
        />
      )}
      {editIdx !== null && ings[editIdx] && (
        <PortionSheet
          title="Ингредиент"
          name={ings[editIdx].name}
          per100={ings[editIdx].per100}
          initialGrams={ings[editIdx].grams}
          saveLabel="Сохранить"
          onClose={() => setEditIdx(null)}
          onSave={(grams) => setIngs((prev) => prev.map((x, i) => (i === editIdx ? { ...x, grams } : x)))}
          deleteLabel="Убрать из блюда"
          onDelete={async () => setIngs((prev) => prev.filter((_, i) => i !== editIdx))}
        />
      )}
    </Sheet>
  )
}
