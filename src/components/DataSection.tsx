import { useEffect, useRef, useState } from 'react'
import { BackupError, importAll, parseBackup, type BackupData } from '../db/backup'
import { useSetting } from '../db/hooks'
import Sheet from './Sheet'
import BackupButton from './BackupButton'
import FileButton from './FileButton'
import { Toggle } from './ui'
import { db } from '../db/db'
import { entriesToCsv } from '../lib/csv'
import { todayStr } from '../lib/date'
import { setPrefs, usePrefs } from '../settings/prefs'
import { useLiveQuery } from 'dexie-react-hooks'
import { Section } from './ui'

function fmtDate(ts: number) {
  return new Date(ts).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
}

export default function DataSection() {
  const prefs = usePrefs()
  const photos = useLiveQuery(() => db.entries.filter((e) => !!e.photo).count(), [])
  const last = useSetting('lastBackupAt')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, setPending] = useState<{ data: BackupData; skipped: number; exportedAt?: string } | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [])

  async function onFile(f: File | undefined) {
    if (fileRef.current) fileRef.current.value = ''
    if (!f) return
    setMsg(null)
    try {
      if (f.size > 50 * 1024 * 1024) throw new BackupError('Файл слишком большой для резервной копии.')
      setPending(parseBackup(await f.text()))
    } catch (e) {
      setMsg({ ok: false, text: e instanceof BackupError ? e.message : 'Не удалось прочитать файл.' })
    }
  }

  async function apply(mode: 'merge' | 'replace') {
    if (!pending) return
    if (mode === 'replace' && !confirm('Заменить ВСЕ текущие данные данными из копии? Текущие записи будут стёрты.')) return
    try {
      await importAll(pending.data, mode)
      const n = pending.data.entries.length
      setMsg({
        ok: true,
        text: `Готово: загружено записей дневника — ${n}${pending.skipped ? `, пропущено повреждённых — ${pending.skipped}` : ''}.`,
      })
      setPending(null)
    } catch {
      setMsg({ ok: false, text: 'Не удалось загрузить копию. Текущие данные не изменены.' })
    }
  }

  const c = pending?.data
  return (
    <>
      <Section
        title="Данные и резервная копия"
        footer="Все данные хранятся только на этом телефоне. Если удалить приложение с экрана «Домой» или очистить данные Safari, они пропадут — поэтому раз в неделю делайте копию. Ключ ИИ в копию не входит."
      >
        <div className="row">
          <span className="row-label">Последняя копия</span>
          <span className="row-value">{last ? fmtDate(last) : 'ещё не было'}</span>
        </div>
        {persisted !== null && (
          <div className="row">
            <span className="row-label">Защита от автоочистки</span>
            <span className="row-value">{persisted ? 'включена' : 'нет'}</span>
          </div>
        )}
        <div className="row">
          <BackupButton onResult={setMsg} />
        </div>
        <div className="row">
          <FileButton
            label="Экспорт дневника в CSV (Excel, Numbers)"
            onResult={setMsg}
            makeFile={async () => new File([entriesToCsv(await db.entries.toArray(), prefs.lang)], `kbju-diary-${todayStr()}.csv`, { type: 'text/csv' })}
          />
        </div>
        <div className="row">
          <button className="link" onClick={() => fileRef.current?.click()}>
            Загрузить копию (импорт)
          </button>
        </div>
      </Section>
      <Section title="Фото" footer="Миниатюры фото сохраняются, только если это включено в Настройках → Конфиденциальность.">
        <Toggle label="Фото в резервной копии" checked={prefs.backupPhotos} onChange={(v) => setPrefs({ backupPhotos: v })} />
        <div className="row">
          <span className="row-label">Записей с фото</span>
          <span className="row-value">{photos ?? 0}</span>
        </div>
        <div className="row">
          <button
            className="link danger"
            disabled={!photos}
            onClick={async () => {
              if (!confirm(`Удалить фото из ${photos} записей? Сами записи останутся. Это нельзя отменить.`)) return
              await db.entries.toCollection().modify((e) => {
                delete e.photo
              })
              setMsg({ ok: true, text: 'Все фото удалены.' })
            }}
          >
            Удалить все фото
          </button>
        </div>
      </Section>

      <Section title="Удаление данных" footer="Удаление нельзя отменить. Перед этим сохраните резервную копию.">
        <div className="row">
          <button
            className="link danger"
            onClick={async () => {
              const n = await db.entries.count()
              if (!confirm(`Удалить все записи дневника (${n})? Продукты, блюда, профиль и настройки останутся. Это нельзя отменить.`)) return
              await db.entries.clear()
              setMsg({ ok: true, text: 'Записи дневника удалены.' })
            }}
          >
            Удалить все записи дневника
          </button>
        </div>
        <div className="row">
          <button
            className="link danger"
            onClick={async () => {
              if (!confirm('Удалить ВСЕ данные приложения: записи, продукты, блюда, вес, воду, профиль и настройки? Это нельзя отменить.')) return
              if (!confirm('Точно удалить всё? Восстановить можно только из резервной копии.')) return
              await Promise.all(db.tables.map((t) => t.clear()))
              setMsg({ ok: true, text: 'Все данные удалены. Ключи ИИ удаляются отдельно — в разделе ИИ.' })
            }}
          >
            Удалить все данные приложения
          </button>
        </div>
      </Section>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      {msg && <p className={msg.ok ? 'ok-text' : 'error-text'}>{msg.text}</p>}

      {pending && c && (
        <Sheet title="Загрузка копии" onClose={() => setPending(null)}>
          <div className="card">
            <p>
              <b>В копии{pending.exportedAt ? ` от ${fmtDate(Date.parse(pending.exportedAt))}` : ''}:</b>
            </p>
            <p className="muted">
              записей дневника — {c.entries.length}, продуктов — {c.foods.length}, блюд — {c.dishes.length}, записей веса — {c.weights.length}
              {c.settings.some((s) => s.key === 'profile') ? ', профиль' : ''}.
              {pending.skipped > 0 && ` Повреждённых записей — ${pending.skipped} (будут пропущены).`}
            </p>
          </div>
          <div className="actions">
            <button className="btn wide" onClick={() => apply('merge')}>
              Добавить к текущим данным
            </button>
            <p className="muted small center">Совпадающие записи заменятся версией из копии, остальное сохранится.</p>
            <button className="btn wide danger-plain" onClick={() => apply('replace')}>
              Заменить всё данными из копии
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}
