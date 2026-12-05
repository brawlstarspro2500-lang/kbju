import { describe, expect, it } from 'vitest'
import { fitSize } from './image'

describe('уменьшение фото', () => {
  it('большое фото с iPhone 4032×3024 → 1024×768', () => expect(fitSize(4032, 3024)).toEqual({ width: 1024, height: 768 }))
  it('вертикальное', () => expect(fitSize(3024, 4032)).toEqual({ width: 768, height: 1024 }))
  it('маленькое не увеличиваем', () => expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 }))
  it('пустое', () => expect(fitSize(0, 100)).toEqual({ width: 0, height: 0 }))
  it('очень вытянутое', () => expect(fitSize(5000, 10)).toEqual({ width: 1024, height: 2 }))
})
