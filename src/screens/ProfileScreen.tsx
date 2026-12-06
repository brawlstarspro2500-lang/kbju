import { useState } from 'react'
import { db, newId, setSetting, type Profile, type Theme } from '../db/db'
import { useSetting } from '../db/hooks'
import {
  ACTIVITY_LABELS,
  GOAL_LABELS,
  KCAL_PER_GRAM,
  bmr,
  calcTargets,
  tdee,
  validateBody,
  type Activity,
  type BodyParams,
  type Goal,
  type Macros,
  type Sex,
} from '../lib/nutrition'
import { fmt, parseNum } from '../lib/num'
import { todayStr } from '../lib/date'
import { NumberRow, Section, Segmented, Toggle } from '../components/ui'
import AiSettings from '../components/AiSettings'
import DataSection from '../components/DataSection'
import FeaturesSection from '../components/FeaturesSection'
import UpdateButton from '../components/UpdateButton'
import { setPrefs, usePrefs, type EnergyUnit, type MassUnit, type Motion } from '../settings/prefs'

export default function ProfileScreen() {
  const profile = useSetting('profile')
  const theme = useSetting('theme')
  const prefs = usePrefs()
  if (profile === undefined || theme === undefined) return null
  return (
    <>
      <header className="large-title">Настройки</header>
      <Section title="Отображение" footer="Без нормы приложение просто считает съеденное — без «осталось» и без цели.">
        <Toggle label="Норма и остаток" checked={prefs.showTargets} onChange={(v) => setPrefs({ showTargets: v })} />
        <Toggle label="Оценка дня 1–100" checked={prefs.showScore} onChange={(v) => setPrefs({ showScore: v })} />
        <Toggle label="Скрывать калории" checked={prefs.hideCalories} onChange={(v) => setPrefs({ hideCalories: v })} />
      </Section>
      <Section title="Оформление" footer="AMOLED — чистый чёрный фон: на OLED-экранах iPhone экономит заряд.">
        <div className="row">
          <Segmented<Theme>
            value={theme ?? 'auto'}
            onChange={(t) => setSetting('theme', t)}
            options={[
              { value: 'auto', label: 'Авто' },
              { value: 'light', label: 'Светлая' },
              { value: 'dark', label: 'Тёмная' },
              { value: 'amoled', label: 'AMOLED' },
            ]}
          />
        </div>
        <div className="row">
          <span className="row-label">Анимации</span>
        </div>
        <div className="row">
          <Segmented<Motion>
            value={prefs.motion}
            onChange={(m) => setPrefs({ motion: m })}
            options={[
              { value: 'system', label: 'Как в системе' },
              { value: 'reduced', label: 'Меньше' },
              { value: 'full', label: 'Все' },
            ]}
          />
        </div>
        <Toggle label="Тактильная отдача" checked={prefs.haptics} onChange={(v) => setPrefs({ haptics: v })} />
      </Section>
      <Section title="Единицы" footer="Влияет только на показ. Вес порций вводится в граммах.">
        <div className="row">
          <Segmented<EnergyUnit>
            value={prefs.energyUnit}
            onChange={(v) => setPrefs({ energyUnit: v })}
            options={[
              { value: 'kcal', label: 'ккал' },
              { value: 'kj', label: 'кДж' },
            ]}
          />
        </div>
        <div className="row">
          <Segmented<MassUnit>
            value={prefs.massUnit}
            onChange={(v) => setPrefs({ massUnit: v })}
            options={[
              { value: 'g', label: 'граммы' },
              { value: 'oz', label: 'унции' },
            ]}
          />
        </div>
      </Section>
      <h2 className="section-title settings-group">Профиль и норма</h2>
      <ProfileForm initial={profile} />
      <FeaturesSection />
      <AiSettings />
      <DataSection />
      <UpdateButton />
      <p className="muted small center version">
        Версия {__APP_VERSION__} · сборка {new Date(__BUILD_TIME__).toLocaleString('ru-RU')}
      </p>
    </>
  )
}

const str = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','))

function ProfileForm({ initial }: { initial: Profile | null }) {
  const [sex, setSex] = useState<Sex | undefined>(initial?.sex)
  const [age, setAge] = useState(str(initial?.age))
  const [height, setHeight] = useState(str(initial?.heightCm))
  const [weight, setWeight] = useState(str(initial?.weightKg))
  const [activity, setActivity] = useState<Activity | undefined>(initial?.activity)
  const [goal, setGoal] = useState<Goal | undefined>(initial?.goal)
  const [manualOn, setManualOn] = useState(!!initial?.manual)
  const [manual, setManual] = useState({
    kcal: str(initial?.manual?.kcal),
    protein: str(initial?.manual?.protein),
    fat: str(initial?.manual?.fat),
    carbs: str(initial?.manual?.carbs),
  })
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const body: Partial<BodyParams> = {
    sex,
    age: parseNum(age) ?? undefined,
    heightCm: parseNum(height) ?? undefined,
    weightKg: parseNum(weight) ?? undefined,
    activity,
    goal,
  }
  const bodyError = validateBody(body)
  const calc = bodyError ? null : calcTargets(body as BodyParams)

  function turnManual(on: boolean) {
    setManualOn(on)
    // При включении подставляем расчётные значения, чтобы было от чего отталкиваться.
    if (on && calc && !manual.kcal) {
      setManual({ kcal: str(calc.kcal), protein: str(calc.protein), fat: str(calc.fat), carbs: str(calc.carbs) })
    }
  }

  async function save() {
    setMessage(null)
    if (bodyError) return setMessage({ ok: false, text: bodyError })
    let manualTargets: Macros | null = null
    if (manualOn) {
      const m = {
        kcal: parseNum(manual.kcal),
        protein: parseNum(manual.protein),
        fat: parseNum(manual.fat),
        carbs: parseNum(manual.carbs),
      }
      if (m.kcal === null || m.kcal < 500 || m.kcal > 10000) return setMessage({ ok: false, text: 'Калории — от 500 до 10 000' })
      for (const [k, label] of [['protein', 'Белки'], ['fat', 'Жиры'], ['carbs', 'Углеводы']] as const) {
        const v = m[k]
        if (v === null || v < 0 || v > 1000) return setMessage({ ok: false, text: `${label} — от 0 до 1000 г` })
      }
      manualTargets = m as Macros
    }
    const p: Profile = { ...(body as BodyParams), manual: manualTargets, updatedAt: Date.now() }
    await db.transaction('rw', db.settings, db.weights, async () => {
      await db.settings.put({ key: 'profile', value: p })
      // Вес из профиля попадает в историю веса (одна запись на день).
      const today = todayStr()
      const existing = await db.weights.where('date').equals(today).first()
      if (existing) await db.weights.update(existing.id, { weightKg: p.weightKg })
      else await db.weights.add({ id: newId(), date: today, weightKg: p.weightKg })
    })
    setMessage({ ok: true, text: 'Сохранено' })
  }

  return (
    <>
      <Section title="О себе">
        <div className="row">
          <Segmented<Sex>
            value={sex}
            onChange={setSex}
            options={[
              { value: 'female', label: 'Женский' },
              { value: 'male', label: 'Мужской' },
            ]}
          />
        </div>
        <NumberRow label="Возраст" value={age} onChange={setAge} unit="лет" placeholder="30" />
        <NumberRow label="Рост" value={height} onChange={setHeight} unit="см" placeholder="170" />
        <NumberRow label="Вес" value={weight} onChange={setWeight} unit="кг" placeholder="70" />
      </Section>

      <Section title="Активность">
        {(Object.keys(ACTIVITY_LABELS) as Activity[]).map((a) => (
          <button key={a} type="button" className="row choice" onClick={() => setActivity(a)}>
            <span className="row-label">{ACTIVITY_LABELS[a]}</span>
            {activity === a && <span className="check">✓</span>}
          </button>
        ))}
      </Section>

      <Section title="Цель">
        <div className="row">
          <Segmented<Goal>
            value={goal}
            onChange={setGoal}
            options={(Object.keys(GOAL_LABELS) as Goal[]).map((g) => ({ value: g, label: GOAL_LABELS[g] }))}
          />
        </div>
      </Section>

      <Section
        title="Расчётная норма"
        footer="Формула Миффлина — Сан Жеора. Похудение: −15 % калорий, набор: +10 %. Белок 1,6–1,8 г на кг веса, жиры 30 % калорий, остальное — углеводы. Это ориентир, а не медицинская рекомендация."
      >
        {calc ? (
          <>
            <div className="row">
              <span className="row-label">Базовый обмен</span>
              <span className="row-value">{fmt(bmr(body as BodyParams))} ккал</span>
            </div>
            <div className="row">
              <span className="row-label">С учётом активности</span>
              <span className="row-value">{fmt(tdee(body as BodyParams))} ккал</span>
            </div>
            <div className="row">
              <span className="row-label">Норма для цели</span>
              <span className="row-value strong">{fmt(calc.kcal)} ккал</span>
            </div>
            <div className="row">
              <span className="row-label">Б / Ж / У</span>
              <span className="row-value">
                {calc.protein} / {calc.fat} / {calc.carbs} г
              </span>
            </div>
          </>
        ) : (
          <div className="row muted">{bodyError}</div>
        )}
      </Section>

      <Section title="Своя норма" footer="Включите, если хотите задать калории и БЖУ вручную — например, по совету врача или тренера.">
        <Toggle label="Задать вручную" checked={manualOn} onChange={turnManual} />
        {manualOn && (
          <>
            <NumberRow label="Калории" value={manual.kcal} onChange={(v) => setManual({ ...manual, kcal: v })} unit="ккал" />
            <NumberRow label="Белки" value={manual.protein} onChange={(v) => setManual({ ...manual, protein: v })} unit="г" />
            <NumberRow label="Жиры" value={manual.fat} onChange={(v) => setManual({ ...manual, fat: v })} unit="г" />
            <NumberRow label="Углеводы" value={manual.carbs} onChange={(v) => setManual({ ...manual, carbs: v })} unit="г" />
            <div className="row muted">
              По БЖУ получается{' '}
              {fmt(
                (parseNum(manual.protein) ?? 0) * KCAL_PER_GRAM.protein +
                  (parseNum(manual.fat) ?? 0) * KCAL_PER_GRAM.fat +
                  (parseNum(manual.carbs) ?? 0) * KCAL_PER_GRAM.carbs,
              )}{' '}
              ккал
            </div>
          </>
        )}
      </Section>

      <div className="actions">
        <button className="btn wide" onClick={save}>
          Сохранить
        </button>
        {message && <p className={message.ok ? 'ok-text' : 'error-text'}>{message.text}</p>}
      </div>
    </>
  )
}
