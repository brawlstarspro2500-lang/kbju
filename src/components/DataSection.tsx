import { useEffect, useRef, useState } from 'react'
import { BackupError, importAll, parseBackup, type BackupData } from '../db/backup'
import { useSetting } from '../db/hooks'
import { saveBackup } from '../lib/share'
import Sheet from './Sheet'
import { Section } from './ui'

function fmtDate(ts: number) {
  return new Date(ts).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
}

export default function DataSection() {
  const last = useSetting('lastBackupAt')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, setPending] = useState<{ data: BackupData; skipped: number; exportedAt?: string } | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [])

  async function doExport() {
    setMsg(null)
    try {
      const ok = await saveBackup()
      if (ok) setMsg({ ok: true, text: 'Копия создана. Сохраните файл в «Файлы» или iCloud Drive.' })
    } catch {
      setMsg({ ok: false, text: 'Не удалось создать копию. Попробуйте ещё раз.' })
    }
  }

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
          <button className="link strong" onClick={doExport}>
            Сохранить копию (экспорт)
          </button>
        </div>
        <div className="row">
          <button className="link" onClick={() => fileRef.current?.click()}>
            Загрузить копию (импорт)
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
