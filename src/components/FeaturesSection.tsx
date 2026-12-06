import { tr } from '../i18n'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, setSetting, type Features } from '../db/db'
import { mergeFeatures } from '../db/repo'
import { parseNum } from '../lib/num'
import { useState } from 'react'
import { NumberRow, Section, Toggle } from './ui'

export function useFeatures(): Features | undefined {
  return useLiveQuery(async () => mergeFeatures((await db.settings.get('features'))?.value), [])
}

/** Профиль → «Дополнительно»: вода и напоминания. Всё выключено по умолчанию. */
export default function FeaturesSection() {
  const f = useFeatures()
  const [goal, setGoal] = useState<string | null>(null)
  if (!f) return null
  const save = (patch: Partial<Features>) => setSetting('features', { ...f, ...patch })

  return (
    <>
      <Section title={tr("Дополнительно")} footer={tr("Карточка воды появится на экране «Сегодня» только когда учёт включён.")}>
        <Toggle label={tr("Учёт воды")} checked={f.water} onChange={(v) => save({ water: v })} />
        {f.water && (
          <NumberRow
            label={tr("Цель в день")}
            unit={tr("мл")}
            value={goal ?? String(f.waterGoalMl)}
            onChange={(v) => {
              setGoal(v)
              const n = parseNum(v)
              if (n !== null && n >= 500 && n <= 6000) void save({ waterGoalMl: Math.round(n) })
            }}
          />
        )}
      </Section>
      <Section
        title={tr("Напоминания")}
        footer={tr("Напоминания показываются внутри приложения, когда вы его открываете. Присылать уведомления на заблокированный экран iPhone разрешает только сайтам со своим сервером — у этого приложения сервера нет.")}
      >
        <Toggle label={tr("Записать еду")} checked={f.reminders.meals} onChange={(v) => save({ reminders: { ...f.reminders, meals: v } })} />
        <Toggle
          label={tr("Выпить воды")}
          checked={f.reminders.water && f.water}
          onChange={(v) => save({ reminders: { ...f.reminders, water: v }, ...(v ? { water: true } : {}) })}
        />
      </Section>
    </>
  )
}
