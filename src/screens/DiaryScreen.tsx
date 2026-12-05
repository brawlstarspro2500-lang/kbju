import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Entry, type MealType } from '../db/db'
import { useSetting } from '../db/hooks'
import { MEALS, copyMeal, deleteEntry, mealByTime, updateEntry } from '../db/repo'
import { effectiveTargets } from '../lib/targets'
import { macrosFor, sumEntries } from '../lib/food'
import { addDays, dayLabel, todayStr } from '../lib/date'
import { fmt } from '../lib/num'
import MacroSummary from '../components/MacroSummary'
import BackupReminder from '../components/BackupReminder'
import DayTotal from '../components/DayTotal'
import WaterCard from '../components/WaterCard'
import Reminders from '../components/Reminders'
import { useFeatures } from '../components/FeaturesSection'
import AddFoodSheet from './AddFoodSheet'
import PortionSheet from './PortionSheet'
import PhotoSheet from './PhotoSheet'
import TextAiSheet from './TextAiSheet'
import DayScoreSheet from './DayScoreSheet'
import { useApiKey } from '../components/AiSettings'

export default function DiaryScreen({ onOpenProfile }: { onOpenProfile: () => void }) {
  const profile = useSetting('profile')
  const [date, setDate] = useState(todayStr())
  const [copying, setCopying] = useState(false)
  const features = useFeatures()
  const [tick, setTick] = useState(0)
  const [scoreOpen, setScoreOpen] = useState(false)
  const scores = useSetting('dayScores')
  const apiKey = useApiKey()
  const cameraRef = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState<{ file?: File; meal: MealType } | null>(null)
  const [textMeal, setTextMeal] = useState<MealType | null>(null)
  // Приложение на iPhone может «висеть» в памяти несколько дней. Если был открыт «сегодня»,
  // а наступил новый день — при возвращении в приложение переключаемся на новый «сегодня».
  const shownToday = useRef(todayStr())
  useEffect(() => {
    const onWake = () => {
      setTick((t) => t + 1)
      const now = todayStr()
      if (now !== shownToday.current) {
        setDate((d) => (d === shownToday.current ? now : d))
        shownToday.current = now
      }
    }
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('focus', onWake)
    const timer = setInterval(onWake, 60_000)
    return () => {
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('focus', onWake)
      clearInterval(timer)
    }
  }, [])
  const prevDate = addDays(date, -1)
  const entries = useLiveQuery(() => db.entries.where('date').equals(date).sortBy('createdAt'), [date])
  const prevMeals = useLiveQuery(async () => {
    const list = await db.entries.where('date').equals(prevDate).toArray()
    return new Set(list.map((e) => e.meal))
  }, [prevDate])
  const [adding, setAdding] = useState<MealType | null>(null)
  const [editing, setEditing] = useState<Entry | null>(null)

  if (profile === undefined || entries === undefined) return null

  const today = todayStr()
  const eaten = sumEntries(entries)

  return (
    <>
      <header className="day-nav">
        <button className="nav-arrow" onClick={() => setDate(addDays(date, -1))} aria-label="Предыдущий день">
          ‹
        </button>
        <div className="day-title">
          <div className="day-label">{dayLabel(date, today)}</div>
          {date !== today && (
            <button className="link small" onClick={() => setDate(today)}>
              к сегодня
            </button>
          )}
        </div>
        <button className="nav-arrow" onClick={() => setDate(addDays(date, 1))} aria-label="Следующий день">
          ›
        </button>
      </header>

      {profile === null ? (
        <div className="card empty">
          <p className="empty-title">Добро пожаловать!</p>
          <p className="muted">Заполните профиль, чтобы рассчитать вашу норму калорий и БЖУ.</p>
          <button className="btn" onClick={onOpenProfile}>
            Заполнить профиль
          </button>
        </div>
      ) : (
        <MacroSummary eaten={eaten} target={effectiveTargets(profile)} />
      )}
      <div className="card">
        <DayTotal total={eaten} approx={entries.some((e) => e.approx)} onOpen={() => setScoreOpen(true)} score={scores?.[date]?.score} />
      </div>
      {features && date === today && <Reminders today={today} features={features} tick={tick} />}
      {features?.water && <WaterCard date={date} goalMl={features.waterGoalMl} />}

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) setPhoto({ file: f, meal: mealByTime() })
        }}
      />
      <div className="ai-row">
        <button
          className="btn photo-cta"
          onClick={() => (apiKey ? cameraRef.current?.click() : setPhoto({ meal: mealByTime() }))}
        >
          📷 Фото еды
        </button>
        <button className="btn photo-cta secondary-strong" onClick={() => setTextMeal(mealByTime())}>
          ✍️ Написать
        </button>
      </div>
      <p className="muted small center photo-cta-hint">ИИ посчитает КБЖУ по фото или по описанию — вы проверите и добавите</p>

      <BackupReminder />

      {MEALS.map((meal) => {
        const items = entries.filter((e) => e.meal === meal.id)
        const total = sumEntries(items)
        const canRepeat = items.length === 0 && prevMeals?.has(meal.id)
        return (
          <section className="section meal" key={meal.id}>
            <div className="meal-head">
              <h2>{meal.label}</h2>
              <span className="muted">{items.length > 0 ? `${fmt(total.kcal)} ккал` : ''}</span>
            </div>
            {items.length > 0 && (
              <div className="meal-macros">
                Б {fmt(total.protein)} г · Ж {fmt(total.fat)} г · У {fmt(total.carbs)} г
              </div>
            )}
            <div className="group">
              {items.map((e) => {
                const m = macrosFor(e.per100, e.grams)
                return (
                  <button key={e.id} className="row item entry" onClick={() => setEditing(e)}>
                    <span className="item-main">
                      <span className="item-name">
                        {e.name}
                        {e.approx && <span className="badge">≈</span>}
                      </span>
                      <span className="item-sub">
                        {fmt(e.grams)} г · Б {fmt(m.protein, 1)} · Ж {fmt(m.fat, 1)} · У {fmt(m.carbs, 1)}
                      </span>
                    </span>
                    <span className="entry-kcal">{fmt(m.kcal)}</span>
                  </button>
                )
              })}
              <div className="row meal-actions">
                <button className="link add" onClick={() => setAdding(meal.id)}>
                  + Добавить
                </button>
                {canRepeat && (
                  <button
                    className="link"
                    disabled={copying}
                    onClick={async () => {
                      if (copying) return
                      setCopying(true)
                      try {
                        await copyMeal(prevDate, date, meal.id)
                      } finally {
                        setCopying(false)
                      }
                    }}
                    title="Скопировать этот приём пищи с предыдущего дня"
                  >
                    ↻ Как {date === today ? 'вчера' : 'в прошлый день'}
                  </button>
                )}
              </div>
            </div>
          </section>
        )
      })}

      {photo && (
        <PhotoSheet
          date={date}
          meal={photo.meal}
          initialFile={photo.file}
          onClose={() => setPhoto(null)}
          onDone={() => setPhoto(null)}
        />
      )}
      {scoreOpen && <DayScoreSheet date={date} entries={entries} profile={profile} onClose={() => setScoreOpen(false)} />}
      {textMeal && <TextAiSheet date={date} meal={textMeal} onClose={() => setTextMeal(null)} onDone={() => setTextMeal(null)} />}
      {adding && <AddFoodSheet date={date} meal={adding} onClose={() => setAdding(null)} />}
      {editing && (
        <PortionSheet
          title="Запись"
          name={editing.name}
          per100={editing.per100}
          initialGrams={editing.grams}
          meal={editing.meal}
          approx={editing.approx}
          saveLabel="Сохранить"
          onClose={() => setEditing(null)}
          onSave={(grams, meal) => updateEntry(editing.id, { grams, meal })}
          onDelete={() => deleteEntry(editing.id)}
        />
      )}
    </>
  )
}
