// Проверка обновлений приложения. iPhone сам проверяет их редко (в основном при «холодном» запуске),
// поэтому проверяем при каждом возвращении в приложение, раз в час и по кнопке в Профиле.

let registration: ServiceWorkerRegistration | undefined

export function setRegistration(r: ServiceWorkerRegistration | undefined) {
  registration = r
}

/** Спросить сервер, нет ли новой версии. Если есть — появится плашка «Доступна новая версия». */
export async function checkForUpdate(): Promise<'checked' | 'offline' | 'unavailable'> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline'
  const r = registration ?? (await navigator.serviceWorker?.getRegistration())
  if (!r) return 'unavailable'
  await r.update()
  return 'checked'
}

/** Есть ли уже скачанная, но ещё не включённая версия. */
export async function hasWaitingUpdate(): Promise<boolean> {
  const r = registration ?? (await navigator.serviceWorker?.getRegistration())
  return !!r?.waiting
}
