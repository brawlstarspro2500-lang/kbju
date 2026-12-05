import { useState } from 'react'
import type { Food } from '../db/db'
import { createFood, deleteFood, updateFood } from '../db/repo'
import { kcalFromMacros, validatePer100, type Per100 } from '../lib/food'
import { fmt, parseNum } from '../lib/num'
import Sheet from '../components/Sheet'
import TextRow from '../components/TextRow'
import { NumberRow, Section } from '../components/ui'

const str = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','))

/** Создание или изменение своего продукта (значения на 100 г). */
export default function FoodFormSheet({
  food,
  initialName = '',
  onClose,
  onSaved,
}: {
  food?: Food
  initialName?: string
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const [name, setName] = useState(food?.name ?? initialName)
  const [brand, setBrand] = useState(food?.brand ?? '')
  const [kcal, setKcal] = useState(str(food?.kcal))
  const [protein, setProtein] = useState(str(food?.protein))
  const [fat, setFat] = useState(str(food?.fat))
  const [carbs, setCarbs] = useState(str(food?.carbs))
  const [error, setError] = useState<string | null>(null)

  const per100 = {
    kcal: parseNum(kcal) ?? undefined,
    protein: parseNum(protein) ?? undefined,
    fat: parseNum(fat) ?? undefined,
    carbs: parseNum(carbs) ?? undefined,
  }
  const macrosKnown = per100.protein !== undefined && per100.fat !== undefined && per100.carbs !== undefined
  const fromMacros = macrosKnown ? kcalFromMacros(per100 as Per100) : null

  async function save() {
    if (!name.trim()) return setError('Введите название')
    const err = validatePer100(per100)
    if (err) return setError(err)
    const data = { name, brand, ...(per100 as Per100) }
    if (food) {
      await updateFood(food.id, data)
      onSaved?.(food.id)
    } else {
      const id = await createFood({ ...data, source: 'user' })
      onSaved?.(id)
    }
    onClose()
  }

  async function remove() {
    if (!food) return
    if (!confirm(`Удалить «${food.name}»? Уже записанные в дневник порции останутся.`)) return
    await deleteFood(food.id)
    onClose()
  }

  return (
    <Sheet title={food ? 'Продукт' : 'Новый продукт'} onClose={onClose} action={{ label: 'Готово', onClick: save }}>
      <Section>
        <TextRow label="Название" value={name} onChange={setName} placeholder="Например, гречка" autoFocus={!food && !initialName} />
        <TextRow label="Бренд" value={brand} onChange={setBrand} placeholder="необязательно" />
      </Section>
      <Section
        title="На 100 г"
        footer={
          fromMacros !== null
            ? `По БЖУ получается ≈ ${fmt(fromMacros)} ккал. Если сильно отличается от калорий — проверьте цифры на упаковке.`
            : 'Возьмите цифры с упаковки или из справочника.'
        }
      >
        <NumberRow label="Калории" value={kcal} onChange={setKcal} unit="ккал" placeholder="0" />
        <NumberRow label="Белки" value={protein} onChange={setProtein} unit="г" placeholder="0" />
        <NumberRow label="Жиры" value={fat} onChange={setFat} unit="г" placeholder="0" />
        <NumberRow label="Углеводы" value={carbs} onChange={setCarbs} unit="г" placeholder="0" />
      </Section>
      {error && <p className="error-text">{error}</p>}
      <div className="actions">
        <button className="btn wide" onClick={save}>
          Сохранить
        </button>
        {food && (
          <button className="btn wide danger-plain" onClick={remove}>
            Удалить продукт
          </button>
        )}
      </div>
    </Sheet>
  )
}
