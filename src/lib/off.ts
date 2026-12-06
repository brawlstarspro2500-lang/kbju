// Поиск товара по штрихкоду в Open Food Facts — открытой бесплатной базе продуктов.
// https://world.openfoodfacts.org — регистрация и ключ не нужны.
import { tr } from '../i18n'
import type { Per100 } from './food'
import { validatePer100 } from './food'

export interface OffProduct extends Per100 {
  name: string
  brand?: string
  barcode: string
  /** У товара в базе нет части КБЖУ — пользователю нужно дописать с упаковки. */
  incomplete: boolean
}

export type OffResult =
  | { status: 'found'; product: OffProduct }
  | { status: 'not_found' }
  | { status: 'error'; message: string }

const FIELDS = 'code,product_name,product_name_ru,generic_name,generic_name_ru,brands,nutriments'

function num(v: unknown): number | undefined {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** Разбор ответа Open Food Facts. Ничего не доверяем: проверяем типы и диапазоны. */
export function parseOffResponse(json: unknown, barcode: string): OffResult {
  if (!json || typeof json !== 'object') return { status: 'error', message: tr("Непонятный ответ от Open Food Facts") }
  const j = json as Record<string, unknown>
  if (j.status === 0 || j.status === 'failure' || !j.product || typeof j.product !== 'object') return { status: 'not_found' }
  const p = j.product as Record<string, unknown>
  const n = (p.nutriments && typeof p.nutriments === 'object' ? p.nutriments : {}) as Record<string, unknown>

  let kcal = num(n['energy-kcal_100g'])
  if (kcal === undefined) {
    const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g']) // energy_100g в базе хранится в кДж
    if (kj !== undefined) kcal = kj / 4.184
  }
  const protein = num(n['proteins_100g'])
  const fat = num(n['fat_100g'])
  const carbs = num(n['carbohydrates_100g'])
  const fiber = num(n['fiber_100g'])

  const name =
    str(p.product_name_ru) ?? str(p.product_name) ?? str(p.generic_name_ru) ?? str(p.generic_name) ?? `Товар ${barcode}`
  const brand = str(p.brands)?.split(',')[0]?.trim()

  const values = { kcal: kcal ?? 0, protein: protein ?? 0, fat: fat ?? 0, carbs: carbs ?? 0 }
  let incomplete = [kcal, protein, fat, carbs].some((v) => v === undefined)
  // Явно ошибочные данные (бывает в открытой базе) — не подставляем, просим ввести вручную.
  if (validatePer100(values) !== null) {
    incomplete = true
    values.kcal = values.protein = values.fat = values.carbs = 0
  }

  return {
    status: 'found',
    product: {
      name,
      brand,
      barcode,
      kcal: Math.round(values.kcal),
      protein: round1(values.protein),
      fat: round1(values.fat),
      carbs: round1(values.carbs),
      ...(fiber !== undefined && fiber <= 100 ? { fiber: round1(fiber) } : {}),
      incomplete,
    },
  }
}

/** Запрос в Open Food Facts. Понятные ошибки: нет интернета, сервер не отвечает. */
export async function fetchOff(barcode: string, fetchFn: typeof fetch = fetch, timeoutMs = 10000): Promise<OffResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    return { status: 'error', message: tr("Нет интернета. Поиск по штрихкоду работает только онлайн — можно ввести продукт вручную.") }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetchFn(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${FIELDS}`,
      { signal: ctrl.signal },
    )
    if (res.status === 404) return { status: 'not_found' }
    if (!res.ok) return { status: 'error', message: tr('Open Food Facts временно не отвечает (код {c}). Попробуйте позже.', { c: res.status }) }
    return parseOffResponse(await res.json(), barcode)
  } catch (e) {
    if ((e as Error).name === 'AbortError') return { status: 'error', message: tr("Open Food Facts не ответил за 10 секунд. Проверьте интернет.") }
    return { status: 'error', message: tr("Не удалось связаться с Open Food Facts. Проверьте интернет.") }
  } finally {
    clearTimeout(timer)
  }
}

// ---------- Поиск по названию (для ИИ-помощника) ----------

export interface OffSearchItem {
  name: string
  brand?: string
  code?: string
  per100: Per100
}

/** Разбор ответа поиска Open Food Facts (search.openfoodfacts.org). Берём до 5 правдоподобных товаров. */
export function parseOffSearch(json: unknown): OffSearchItem[] {
  const hits = (json as { hits?: unknown })?.hits
  if (!Array.isArray(hits)) return []
  const out: OffSearchItem[] = []
  for (const h of hits) {
    if (!h || typeof h !== 'object') continue
    const p = h as Record<string, unknown>
    const n = (p.nutriments && typeof p.nutriments === 'object' ? p.nutriments : {}) as Record<string, unknown>
    let kcal = num(n['energy-kcal_100g'])
    if (kcal === undefined) {
      const kj = num(n['energy-kj_100g'])
      if (kj !== undefined) kcal = kj / 4.184
    }
    const per100 = { kcal, protein: num(n['proteins_100g']), fat: num(n['fat_100g']), carbs: num(n['carbohydrates_100g']) }
    if (Object.values(per100).some((v) => v === undefined)) continue
    if (validatePer100(per100) !== null) continue
    const name = str(p.product_name_ru) ?? str(p.product_name)
    if (!name) continue
    const brandsRaw = Array.isArray(p.brands) ? p.brands[0] : p.brands
    const brand = str(brandsRaw)?.replace(/^[a-z]{2}:/, '').split(',')[0].trim()
    out.push({
      name: name.slice(0, 80),
      brand: brand || undefined,
      code: str(p.code),
      per100: {
        kcal: Math.round(per100.kcal!),
        protein: round1(per100.protein!),
        fat: round1(per100.fat!),
        carbs: round1(per100.carbs!),
        ...(num(n['fiber_100g']) !== undefined && num(n['fiber_100g'])! <= 100 ? { fiber: round1(num(n['fiber_100g'])!) } : {}),
      },
    })
    if (out.length >= 5) break
  }
  return out
}

/** Поиск товаров по названию. Ошибки не роняют помощника — он просто скажет, что поиск не удался. */
export async function searchOff(query: string, fetchFn: typeof fetch = fetch, timeoutMs = 8000): Promise<{ results: OffSearchItem[] } | { error: string }> {
  const q = query.trim().slice(0, 100)
  if (!q) return { results: [] }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { error: tr("нет интернета") }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetchFn(
      `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=15&fields=code,product_name,product_name_ru,brands,nutriments`,
      { signal: ctrl.signal },
    )
    if (!res.ok) return { error: `Open Food Facts ответил кодом ${res.status}` }
    return { results: parseOffSearch(await res.json()) }
  } catch {
    return { error: tr("Open Food Facts не ответил") }
  } finally {
    clearTimeout(timer)
  }
}
