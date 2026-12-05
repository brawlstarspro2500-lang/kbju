import { useSetting } from '../db/hooks'
import { effectiveTargets } from '../lib/targets'
import MacroSummary from '../components/MacroSummary'

export default function TodayScreen({ onOpenProfile }: { onOpenProfile: () => void }) {
  const profile = useSetting('profile')

  if (profile === undefined) return null // загрузка

  return (
    <>
      <header className="large-title">Сегодня</header>
      {profile === null ? (
        <div className="card empty">
          <p className="empty-title">Добро пожаловать!</p>
          <p className="muted">Заполните профиль, чтобы рассчитать вашу норму калорий и БЖУ.</p>
          <button className="btn" onClick={onOpenProfile}>
            Заполнить профиль
          </button>
        </div>
      ) : (
        <MacroSummary eaten={{ kcal: 0, protein: 0, fat: 0, carbs: 0 }} target={effectiveTargets(profile)} />
      )}
    </>
  )
}
