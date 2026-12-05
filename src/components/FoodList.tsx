import type { Food } from '../db/db'
import { fmt } from '../lib/num'

export default function FoodList({
  foods,
  emptyText,
  onPick,
  onStar,
}: {
  foods: Food[]
  emptyText: string
  onPick: (f: Food) => void
  onStar: (f: Food) => void
}) {
  if (foods.length === 0) return <p className="muted center pad">{emptyText}</p>
  return (
    <div className="group list">
      {foods.map((f) => (
        <div className="row item" key={f.id}>
          <button className="item-main" onClick={() => onPick(f)}>
            <span className="item-name">{f.name}</span>
            <span className="item-sub">
              {f.brand ? f.brand + ' · ' : ''}
              {fmt(f.kcal)} ккал · Б {fmt(f.protein, 1)} · Ж {fmt(f.fat, 1)} · У {fmt(f.carbs, 1)} на 100 г
            </span>
          </button>
          <button
            className={'star' + (f.favorite ? ' on' : '')}
            onClick={() => onStar(f)}
            aria-label={f.favorite ? 'Убрать из избранного' : 'В избранное'}
          >
            {f.favorite ? '★' : '☆'}
          </button>
        </div>
      ))}
    </div>
  )
}
