import { locale } from '../i18n'
import { tr } from '../i18n'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type MealType } from '../db/db'
import { useSetting } from '../db/hooks'
import { MEALS } from '../db/repo'
import { effectiveTargets } from '../lib/targets'
import { sumEntries } from '../lib/food'
import { parseDateStr } from '../lib/date'
import { fmt } from '../lib/num'
import { useToday } from '../lib/useToday'
import { usePrefs } from '../settings/prefs'
import MacroSummary from '../components/MacroSummary'
import BackupReminder from '../components/BackupReminder'
import DayTotal from '../components/DayTotal'
import WaterCard from '../components/WaterCard'
import Reminders from '../components/Reminders'
import { useFeatures } from '../components/FeaturesSection'
import DayScoreSheet from './DayScoreSheet'
import WeekStrip from '../components/WeekStrip'
import MonthCalendar from '../components/MonthCalendar'
import RecentDishes from '../components/RecentDishes'
import type { Tab } from '../components/TabBar'

/** Главная: сегодняшний день одним взглядом. */
export default function HomeScreen({ go, openAssistant, openDay }: { go: (t: Tab) => void; openAssistant: () => void; openDay: (d: string) => void }) {
  const [calendar, setCalendar] = useState(false)
  const { today, tick } = useToday()
  const prefs = usePrefs()
  const profile = useSetting('profile')
  const features = useFeatures()
  const scores = useSetting('dayScores')
  const [scoreOpen, setScoreOpen] = useState(false)
  const entries = useLiveQuery(() => db.entries.where('date').equals(today).sortBy('createdAt'), [today])
  if (profile === undefined || entries === undefined) return null

  const eaten = sumEntries(entries)
  const dateTitle = parseDateStr(today).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })
  const showRing = prefs.showTargets && profile

  return (
    <>
      <header className="home-head">
        <button className="muted home-date as-plain" onClick={() => setCalendar(true)}>
          {dateTitle} ▾
        </button>
        <h1 className="large-title flush">{tr("Сегодня")}</h1>
      </header>
      <WeekStrip today={today} onPick={openDay} onMore={() => setCalendar(true)} />

      {showRing ? (
        <MacroSummary eaten={eaten} target={effectiveTargets(profile)} hideKcal={prefs.hideCalories} />
      ) : (
        prefs.showTargets &&
        profile === null && (
          <div className="card empty">
            <p className="empty-title">{tr("Добро пожаловать!")}</p>
            <p className="muted">{tr("Заполните профиль в Настройках, чтобы видеть норму калорий и БЖУ. Это необязательно.")}</p>
            <button className="btn" onClick={() => go('settings')}>
              {tr("Заполнить профиль")}
            </button>
          </div>
        )
      )}
      <div className="card">
        <DayTotal
          total={eaten}
          approx={entries.some((e) => e.approx)}
          hideKcal={prefs.hideCalories}
          onOpen={prefs.showScore || prefs.showTargets ? () => setScoreOpen(true) : undefined}
          score={prefs.showScore ? scores?.[today]?.score : undefined}
          showScore={prefs.showScore}
        />
      </div>

      {features && <Reminders today={today} features={features} tick={tick} />}
      {features?.water && <WaterCard date={today} goalMl={features.waterGoalMl} />}

      <div className="ai-row">
        <button className="btn photo-cta" onClick={() => go('scanner')}>
          {tr("📷 ИИ-сканер")}
        </button>
        <button className="btn photo-cta secondary-strong" onClick={openAssistant}>
          {tr("💬 Помощник")}
        </button>
      </div>

      <BackupReminder />

      <RecentDishes today={today} hideKcal={prefs.hideCalories} />

      <section className="section">
        <h2 className="section-title">{tr("Приёмы пищи")}</h2>
        <div className="group">
          {MEALS.map((m) => {
            const items = entries.filter((e) => e.meal === (m.id as MealType))
            const t = sumEntries(items)
            return (
              <button key={m.id} className="row item entry" onClick={() => go('diary')}>
                <span className="item-main">
                  <span className="item-name">{m.label}</span>
                  <span className="item-sub">{items.length ? items.map((e) => e.name).join(', ') : tr("пока пусто")}</span>
                </span>
                {items.length > 0 && <span className="entry-kcal">{prefs.hideCalories ? `${tr('Б')} ${fmt(t.protein)}` : fmt(t.kcal)}</span>}
              </button>
            )
          })}
        </div>
      </section>

      {calendar && <MonthCalendar value={today} onPick={(d) => { setCalendar(false); openDay(d) }} onClose={() => setCalendar(false)} />}
      {scoreOpen && <DayScoreSheet date={today} entries={entries} profile={profile} onClose={() => setScoreOpen(false)} />}
    </>
  )
}
