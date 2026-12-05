import { setSetting } from '../db/db'
import { backupFileName, exportAll } from '../db/backup'

/**
 * Сохранить резервную копию. На iPhone открывается меню «Поделиться» —
 * выберите «Сохранить в Файлы» (iCloud Drive или «На iPhone») или отправьте себе.
 * Возвращает false, если пользователь отменил.
 */
export async function saveBackup(): Promise<boolean> {
  const now = new Date()
  const backup = await exportAll(now)
  const name = backupFileName(now)
  const blob = new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' })
  const file = new File([blob], name, { type: 'application/json' })

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Резервная копия КБЖУ' })
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
      download(blob, name)
    }
  } else {
    download(blob, name)
  }
  await setSetting('lastBackupAt', now.getTime())
  return true
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

/** Нужно ли напомнить о копии: есть записи и копии не было 7 дней. */
export function backupDue(lastBackupAt: number | null | undefined, snoozeUntil: number | null | undefined, hasData: boolean, now = Date.now()) {
  if (!hasData) return false
  if (snoozeUntil && snoozeUntil > now) return false
  return !lastBackupAt || now - lastBackupAt > 7 * 24 * 3600 * 1000
}
