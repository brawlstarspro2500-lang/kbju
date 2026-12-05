import { describe, expect, it } from 'vitest'
import { fetchOff, parseOffResponse, parseOffSearch, searchOff } from './off'
import { cleanBarcode, isValidBarcode, normalizeScanned, upcEtoA } from './barcode'

describe('штрихкоды', () => {
  it('правильные', () => {
    expect(isValidBarcode('4607001771555')).toBe(true) // EAN-13
    expect(isValidBarcode('3017620422003')).toBe(true) // Nutella
    expect(isValidBarcode('96385074')).toBe(true) // EAN-8
    expect(isValidBarcode('036000291452')).toBe(true) // UPC-A
  })
  it('опечатка и мусор', () => {
    expect(isValidBarcode('3017620422004')).toBe(false)
    expect(isValidBarcode('12345')).toBe(false)
    expect(isValidBarcode('abc')).toBe(false)
  })
  it('очистка', () => expect(cleanBarcode(' 301-7620 42200 3 ')).toBe('3017620422003'))
})

describe('ответ Open Food Facts', () => {
  const ok = {
    status: 1,
    product: {
      product_name: 'Nutella',
      product_name_ru: 'Нутелла',
      brands: 'Ferrero, Nutella',
      nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, fat_100g: 30.9, carbohydrates_100g: 57.5 },
    },
  }
  it('полный товар', () => {
    const r = parseOffResponse(ok, '3017620422003')
    expect(r).toEqual({
      status: 'found',
      product: { name: 'Нутелла', brand: 'Ferrero', barcode: '3017620422003', kcal: 539, protein: 6.3, fat: 30.9, carbs: 57.5, incomplete: false },
    })
  })
  it('калории только в кДж', () => {
    const r = parseOffResponse({ status: 1, product: { product_name: 'X', nutriments: { energy_100g: 1000, proteins_100g: 1, fat_100g: 1, carbohydrates_100g: 1 } } }, '1')
    expect(r.status === 'found' && r.product.kcal).toBe(239)
  })
  it('нет части КБЖУ — помечаем как неполный', () => {
    const r = parseOffResponse({ status: 1, product: { product_name: 'Вода', nutriments: { 'energy-kcal_100g': 0 } } }, '1')
    expect(r.status === 'found' && r.product.incomplete).toBe(true)
  })
  it('строки вместо чисел и отрицательные значения', () => {
    const r = parseOffResponse(
      { status: 1, product: { product_name: 'X', nutriments: { 'energy-kcal_100g': '120,5', proteins_100g: -3, fat_100g: '2', carbohydrates_100g: 'abc' } } },
      '1',
    )
    expect(r.status === 'found' && r.product).toMatchObject({ kcal: 121, fat: 2, incomplete: true })
  })
  it('явно ошибочные данные не подставляем', () => {
    const r = parseOffResponse({ status: 1, product: { product_name: 'X', nutriments: { 'energy-kcal_100g': 5000, proteins_100g: 1, fat_100g: 1, carbohydrates_100g: 1 } } }, '1')
    expect(r.status === 'found' && r.product).toMatchObject({ kcal: 0, protein: 0, incomplete: true })
  })
  it('без названия', () => {
    const r = parseOffResponse({ status: 1, product: { nutriments: {} } }, '4600000000000')
    expect(r.status === 'found' && r.product.name).toBe('Товар 4600000000000')
  })
  it('не найден', () => {
    expect(parseOffResponse({ status: 0, status_verbose: 'product not found' }, '1')).toEqual({ status: 'not_found' })
  })
  it('мусор', () => {
    expect(parseOffResponse(null, '1').status).toBe('error')
    expect(parseOffResponse('<html>', '1').status).toBe('error')
  })
})

describe('запрос', () => {
  const resp = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }))
  it('404 — не найден', async () => {
    expect(await fetchOff('1', () => resp(404, { status: 0 }))).toEqual({ status: 'not_found' })
  })
  it('ошибка сервера', async () => {
    const r = await fetchOff('1', () => resp(503, {}))
    expect(r.status === 'error' && r.message).toMatch(/503/)
  })
  it('нет сети', async () => {
    const r = await fetchOff('1', () => Promise.reject(new TypeError('Failed to fetch')))
    expect(r.status === 'error' && r.message).toMatch(/интернет/)
  })
  it('таймаут', async () => {
    const slow: typeof fetch = (_u, init) =>
      new Promise((_, rej) => init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('x'), { name: 'AbortError' }))))
    const r = await fetchOff('1', slow, 20)
    expect(r.status === 'error' && r.message).toMatch(/не ответил/)
  })
})

describe('UPC-E и нормализация', () => {
  it('развёртка UPC-E', () => {
    expect(upcEtoA('01234565')).toBe('012345000065')
    expect(upcEtoA('04252614')).toBe('042100005264')
  })
  it('UPC-E со сканера принимается и становится EAN-13', () => {
    expect(normalizeScanned('01234565', 'UPC_E')).toBe('0012345000065')
  })
  it('UPC-A → EAN-13', () => expect(normalizeScanned('036000291452', 'UPC_A')).toBe('0036000291452'))
  it('ошибка распознавания отбрасывается', () => expect(normalizeScanned('3017620422004', 'EAN_13')).toBeNull())
})

describe('поиск Open Food Facts', () => {
  const sample = {
    hits: [
      { code: '4870003180193', product_name: 'Гречка', brands: ['xx:Мистраль'], nutriments: { 'energy-kcal_100g': 335, fat_100g: 3.3, carbohydrates_100g: 60.7, proteins_100g: 12.6 } },
      { code: '1', product_name: 'Без БЖУ', nutriments: { 'energy-kcal_100g': 100 } },
      { code: '2', product_name: 'Ошибка', nutriments: { 'energy-kcal_100g': 5000, fat_100g: 1, carbohydrates_100g: 1, proteins_100g: 1 } },
      { code: '3', nutriments: { 'energy-kcal_100g': 100, fat_100g: 1, carbohydrates_100g: 1, proteins_100g: 1 } },
      { code: '4', product_name: 'Только кДж', nutriments: { 'energy-kj_100g': 418.4, fat_100g: 1, carbohydrates_100g: 20, proteins_100g: 2 } },
    ],
  }
  it('берёт только правдоподобные товары с полным КБЖУ', () => {
    const r = parseOffSearch(sample)
    expect(r.map((x) => x.name)).toEqual(['Гречка', 'Только кДж'])
    expect(r[0]).toMatchObject({ brand: 'Мистраль', per100: { kcal: 335, protein: 12.6 } })
    expect(r[1].per100.kcal).toBe(100)
  })
  it('мусор', () => {
    expect(parseOffSearch(null)).toEqual([])
    expect(parseOffSearch({ hits: 'x' })).toEqual([])
  })
  it('сбой сети — не исключение, а { error }', async () => {
    const r = await searchOff('гречка', () => Promise.reject(new TypeError('x')))
    expect(r).toEqual({ error: 'Open Food Facts не ответил' })
  })
  it('успех', async () => {
    const r = await searchOff('гречка', () => Promise.resolve(new Response(JSON.stringify(sample))))
    expect('results' in r && r.results).toHaveLength(2)
  })
})
