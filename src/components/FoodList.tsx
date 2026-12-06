import { tr } from '../i18n'
import { fmt } from '../lib/num'

/** Строка списка: продукт или блюдо (значения на 100 г). */
export interface ListItem {
  id: string
  name: string
  brand?: string
  kcal: number
  protein: number
  fat: number
  carbs: number
  favorite?: 0 | 1
  lastUsedAt?: number
  kind?: 'food' | 'dish'
}

export default function FoodList<T extends ListItem>({
  foods,
  emptyText,
  onPick,
  onStar,
}: {
  foods: T[]
  emptyText: string
  onPick: (f: T) => void
  onStar?: (f: T) => void
}) {
  if (foods.length === 0) return <p className="muted center pad">{emptyText}</p>
  return (
    <div className="group list">
      {foods.map((f) => (
        <div className="row item" key={f.id}>
          <button className="item-main" onClick={() => onPick(f)}>
            <span className="item-name">
              {f.name}
              {f.kind === 'dish' && <span className="badge">{tr("блюдо")}</span>}
            </span>
            <span className="item-sub">
              {f.brand ? f.brand + ' · ' : ''}
              {fmt(f.kcal)} {tr("ккал · Б")} {fmt(f.protein, 1)} {tr("· Ж")} {fmt(f.fat, 1)} {tr("· У")} {fmt(f.carbs, 1)} {tr("на 100 г")}
            </span>
          </button>
          {onStar && (
            <button
              className={'star' + (f.favorite ? ' on' : '')}
              onClick={() => onStar(f)}
              aria-label={f.favorite ? tr("Убрать из избранного") : tr("В избранное")}
            >
              {f.favorite ? '★' : '☆'}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
