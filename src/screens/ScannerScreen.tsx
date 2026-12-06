import { tr } from '../i18n'
import { per100Of } from '../lib/food'
import { useRef, useState } from 'react'
import type { Food, MealType } from '../db/db'
import { MEALS, addEntry, mealByTime } from '../db/repo'
import { todayStr } from '../lib/date'
import { useAi } from '../ai/registry'
import { Segmented } from '../components/ui'
import PhotoSheet from './PhotoSheet'
import TextAiSheet from './TextAiSheet'
import BarcodeFlow from './BarcodeFlow'
import PortionSheet from './PortionSheet'

/** Сканер — главный способ добавить еду: камера, галерея, штрихкод, текст, помощник. */
export default function ScannerScreen({ openAssistant }: { openAssistant: () => void }) {
  const key = useAi().ready
  const [meal, setMeal] = useState<MealType>(mealByTime())
  const [photo, setPhoto] = useState<{ file?: File } | null>(null)
  const [text, setText] = useState(false)
  const [scan, setScan] = useState(false)
  const [food, setFood] = useState<Food | null>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const date = todayStr()

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) setPhoto({ file: f })
  }

  return (
    <>
      <header className="large-title">{tr("Сканер")}</header>
      <div className="row flat">
        <Segmented<MealType> value={meal} onChange={setMeal} options={MEALS.map((m) => ({ value: m.id, label: m.label }))} />
      </div>

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <input ref={galleryRef} type="file" accept="image/*" hidden onChange={pick} />

      <button className="scan-hero" onClick={() => (key ? cameraRef.current?.click() : setPhoto({}))}>
        <span className="scan-hero-icon">📷</span>
        <span className="scan-hero-title">{tr("Сфотографировать еду")}</span>
        <span className="scan-hero-sub">{tr("ИИ определит блюдо, вес и КБЖУ — вы проверите")}</span>
      </button>

      <div className="scan-grid">
        <button className="scan-tile" onClick={() => (key ? galleryRef.current?.click() : setPhoto({}))}>
          <span>🖼</span>{tr("Из галереи")}
        </button>
        <button className="scan-tile" onClick={() => setScan(true)}>
          <span>▥</span>{tr("Штрихкод")}
        </button>
        <button className="scan-tile" onClick={() => setText(true)}>
          <span>✍️</span>{tr("Текстом")}
        </button>
        <button className="scan-tile" onClick={openAssistant}>
          <span>💬</span>{tr("Помощник")}
        </button>
      </div>

      {photo && <PhotoSheet date={date} meal={meal} initialFile={photo.file} onClose={() => setPhoto(null)} onDone={() => setPhoto(null)} />}
      {text && <TextAiSheet date={date} meal={meal} onClose={() => setText(false)} onDone={() => setText(false)} />}
      {scan && <BarcodeFlow onClose={() => setScan(false)} onFood={setFood} />}
      {food && (
        <PortionSheet
          title={tr("Порция")}
          name={food.name}
          per100={food}
          meal={meal}
          onClose={() => setFood(null)}
          onSave={async (grams, m) => {
            await addEntry({ date, meal: m, name: food.name, grams, per100: per100Of(food), foodId: food.id })
          }}
        />
      )}
    </>
  )
}
