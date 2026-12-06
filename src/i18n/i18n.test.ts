import { afterEach, describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { _setLangForTests, t } from './index'
import { EN } from './en'

afterEach(() => _setLangForTests('ru'))

describe('перевод', () => {
  it('по умолчанию — русский', () => expect(t('Сегодня')).toBe('Сегодня'))
  it('английский и подстановки', () => {
    _setLangForTests('en')
    expect(t('Сегодня')).toBe('Today')
    expect(t('Удалить «{n}» из дневника?', { n: 'Soup' })).toBe('Delete “Soup” from the diary?')
    expect(t('нет такой фразы')).toBe('нет такой фразы')
  })
  it('у каждой фразы в коде есть английский перевод', () => {
    const files: string[] = []
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f)
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.(ts|tsx)$/.test(p) && !/\.test\./.test(p)) files.push(p)
      }
    }
    walk('src')
    const missing: string[] = []
    const re = /\btr\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g
    for (const f of files) {
      const s = readFileSync(f, 'utf8')
      for (const m of s.matchAll(re)) {
        const lit = m[1]
        const key = lit[0] === '"' ? JSON.parse(lit) : lit.slice(1, -1).replace(/\\'/g, "'")
        if (!(key in EN)) missing.push(`${f}: ${key}`)
      }
    }
    expect(missing).toEqual([])
  })
  it('подстановки в переводах совпадают', () => {
    for (const [ru, en] of Object.entries(EN)) {
      const a = (ru.match(/\{\w+\}/g) ?? []).sort().join()
      const b = (en.match(/\{\w+\}/g) ?? []).sort().join()
      expect(b, ru).toBe(a)
    }
  })
})
