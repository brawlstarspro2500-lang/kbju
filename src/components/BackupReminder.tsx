import { useLiveQuery } from 'dexie-react-hooks'
import { db, setSetting } from '../db/db'
import { useSetting } from '../db/hooks'
import { backupDue, saveBackup } from '../lib/share'

/** Плашка на главном экране: «давно не было резервной копии». */
export default function BackupReminder() {
  const last = useSetting('lastBackupAt')
  const snooze = useSetting('backupSnoozeUntil')
  const hasData = useLiveQuery(async () => (await db.entries.count()) >= 5, [])
  if (last === undefined || snooze === undefined || hasData === undefined) return null
  if (!backupDue(last, snooze, hasData)) return null
  return (
    <div className="card reminder">
      <div>
        <b>Сделайте резервную копию</b>
        <div className="muted small">{last ? 'Последней копии больше недели.' : 'Копии ещё не было.'} Данные хранятся только на этом телефоне.</div>
      </div>
      <div className="reminder-actions">
        <button className="link" onClick={() => setSetting('backupSnoozeUntil', Date.now() + 3 * 24 * 3600 * 1000)}>
          Позже
        </button>
        <button className="btn small" onClick={() => void saveBackup()}>
          Сохранить
        </button>
      </div>
    </div>
  )
}
