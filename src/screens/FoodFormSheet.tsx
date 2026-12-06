import { tr } from '../i18n'
import { useState } from 'react'
import type { Food } from '../db/db'
import { createFood, deleteFood, updateFood, type FoodInput } from '../db/repo'
import { kcalFromMacros, validatePer100, type Per100 } from '../lib/food'
import { fmt, parseNum } from '../lib/num'
import Sheet from '../components/Sheet'
import TextRow from '../components/TextRow'
import { NumberRow, Section } from '../components/ui'

const str = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','))

/** Заранее заполненные поля (например, из Open Food Facts или по штрихкоду). */
export type FoodPrefill = Partial<FoodInput>

/** Создание или изменение своего продукта (значения на 100 г). */
export default function FoodFormSheet({
  food,
  initialName = '',
  prefill,
  notice,
  noticeKind = 'info',
  onClose,
  onSaved,
}: {
  food?: Food
  initialName?: string
  prefill?: FoodPrefill
  notice?: string
  noticeKind?: 'info' | 'warn'
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const init = food ?? prefill
  const barcode = food?.barcode ?? prefill?.barcode
  const [name, setName] = useState(init?.name ?? initialName)
  const [brand, setBrand] = useState(init?.brand ?? '')
  const [kcal, setKcal] = useState(str(init?.kcal))
  const [protein, setProtein] = useState(str(init?.protein))
  const [fat, setFat] = useState(str(init?.fat))
  const [carbs, setCarbs] = useState(str(init?.carbs))
  const [fiber, setFiber] = useState(str(init?.fiber))
  const [error, setError] = useState<string | null>(null)

  const per100 = {
    kcal: parseNum(kcal) ?? undefined,
    protein: parseNum(protein) ?? undefined,
    fat: parseNum(fat) ?? undefined,
    carbs: parseNum(carbs) ?? undefined,
    ...(fiber.trim() ? { fiber: parseNum(fiber) ?? NaN } : {}),
  }
  const macrosKnown = per100.protein !== undefined && per100.fat !== undefined && per100.carbs !== undefined
  const fromMacros = macrosKnown ? kcalFromMacros(per100 as Per100) : null

  async function save() {
    if (!name.trim()) return setError(tr("Введите название"))
    const err = validatePer100(per100)
    if (err) return setError(err)
    const data = { name, brand, ...(per100 as Per100) }
    try {
      if (food) {
        await updateFood(food.id, data)
        onSaved?.(food.id)
      } else {
        const id = await createFood({ ...data, barcode, source: prefill?.source ?? 'user' })
        onSaved?.(id)
      }
      onClose()
    } catch {
      setError(tr("Не удалось сохранить продукт. Попробуйте ещё раз."))
    }
  }

  async function remove() {
    if (!food) return
    if (!confirm(tr('Удалить «{n}»? Уже записанные в дневник порции останутся.', { n: food.name }))) return
    await deleteFood(food.id)
    onClose()
  }

  return (
    <Sheet title={food ? tr("Продукт") : tr("Новый продукт")} onClose={onClose} action={{ label: tr("Готово"), onClick: save }}>
      {notice && <div className={'card notice' + (noticeKind === 'warn' ? ' warn' : '')}>{notice}</div>}
      <Section>
        <TextRow label={tr("Название")} value={name} onChange={setName} placeholder={tr("Например, гречка")} autoFocus={!food && !initialName && !prefill?.name} />
        <TextRow label={tr("Бренд")} value={brand} onChange={setBrand} placeholder={tr("необязательно")} />
        {barcode && (
          <div className="row">
            <span className="row-label short">{tr("Штрихкод")}</span>
            <span className="row-value">{barcode}</span>
          </div>
        )}
      </Section>
      <Section
        title={tr("На 100 г")}
        footer={
          fromMacros !== null
            ? tr('По БЖУ получается ≈ {n} ккал. Если сильно отличается от калорий — проверьте цифры на упаковке.', { n: fmt(fromMacros) })
            : tr("Возьмите цифры с упаковки или из справочника.")
        }
      >
        <NumberRow label={tr("Калории")} value={kcal} onChange={setKcal} unit={tr("ккал")} placeholder="0" />
        <NumberRow label={tr("Белки")} value={protein} onChange={setProtein} unit={tr("г")} placeholder="0" />
        <NumberRow label={tr("Жиры")} value={fat} onChange={setFat} unit={tr("г")} placeholder="0" />
        <NumberRow label={tr("Углеводы")} value={carbs} onChange={setCarbs} unit={tr("г")} placeholder="0" />
        <NumberRow label={tr("Клетчатка")} value={fiber} onChange={setFiber} unit={tr("г")} placeholder={tr("необяз.")} />
      </Section>
      {error && <p className="error-text">{error}</p>}
      <div className="actions">
        <button className="btn wide" onClick={save}>
          {tr("Сохранить")}
        </button>
        {food && (
          <button className="btn wide danger-plain" onClick={remove}>
            {tr("Удалить продукт")}
          </button>
        )}
      </div>
    </Sheet>
  )
}
