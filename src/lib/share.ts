import { setSetting } from '../db/db'
import { backupFileName, exportAll } from '../db/backup'
import { getPrefs } from '../settings/prefs'

export interface PreparedBackup {
  file: File
  at: number
}

/** Собрать файл копии (чтение базы — асинхронно, поэтому делаем заранее). */
export async function prepareBackup(): Promise<PreparedBackup> {
  const now = new Date()
  const backup = await exportAll(now, { includePhotos: (await getPrefs()).backupPhotos })
  const file = new File([JSON.stringify(backup, null, 1)], backupFileName(now), { type: 'application/json' })
  return { file, at: now.getTime() }
}

export type ShareResult = 'shared' | 'downloaded' | 'cancelled' | 'needs_tap'

/**
 * В приложении (IPA) нет ни <a download>, ни надёжного navigator.share для файлов:
 * пишем файл во временную папку и открываем системное меню «Поделиться» через плагины Capacitor.
 */
async function nativeShare(file: File): Promise<ShareResult> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
  const data = await new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result).split(',')[1] ?? '')
    r.onerror = () => rej(r.error)
    r.readAsDataURL(file)
  })
  const { uri } = await Filesystem.writeFile({ path: file.name, data, directory: Directory.Cache })
  try {
    await Share.share({ title: file.name, url: uri })
    return 'shared'
  } catch (e) {
    if (/cancel/i.test((e as Error).message ?? '')) return 'cancelled'
    throw e
  }
}

/**
 * Отдать готовый файл. На iPhone открывается меню «Поделиться» → «Сохранить в Файлы».
 * Safari разрешает открыть это меню только сразу после нажатия: если между нажатием и вызовом
 * было ожидание, он откажет (NotAllowedError) — тогда возвращаем needs_tap, и интерфейс
 * просит нажать ещё раз (файл уже готов, второй вызов идёт сразу).
 * Дата последней копии записывается только если файл действительно отдан.
 */
/** Отдать любой файл (меню «Поделиться» на iPhone, иначе скачивание). */
export async function deliverFile(file: File, allowDownloadFallback = false): Promise<ShareResult> {
  if (__NATIVE__) return nativeShare(file)
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name })
      return 'shared'
    } catch (e) {
      const name = (e as Error).name
      if (name === 'AbortError') return 'cancelled'
      if (name !== 'NotAllowedError' && !allowDownloadFallback) throw e
      if (!allowDownloadFallback) return 'needs_tap'
    }
  }
  download(file)
  return 'downloaded'
}

export async function deliverBackup(p: PreparedBackup, allowDownloadFallback = false): Promise<ShareResult> {
  if (__NATIVE__) {
    const r = await nativeShare(p.file)
    // Дата копии пишется, только если файл действительно отдан
    if (r === 'shared') await setSetting('lastBackupAt', p.at)
    return r
  }
  if (navigator.canShare?.({ files: [p.file] })) {
    try {
      await navigator.share({ files: [p.file], title: 'Резервная копия КБЖУ' })
    } catch (e) {
      const name = (e as Error).name
      if (name === 'AbortError') return 'cancelled'
      if (name !== 'NotAllowedError' && !allowDownloadFallback) throw e
      if (!allowDownloadFallback) return 'needs_tap'
      // Повторное нажатие тоже не открыло меню — просто скачиваем файл.
      download(p.file)
      await setSetting('lastBackupAt', p.at)
      return 'downloaded'
    }
    await setSetting('lastBackupAt', p.at)
    return 'shared'
  }
  download(p.file)
  await setSetting('lastBackupAt', p.at)
  return 'downloaded'
}

function download(file: File) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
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
