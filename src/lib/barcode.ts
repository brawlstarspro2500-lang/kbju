/** Оставляет только цифры. */
export function cleanBarcode(s: string): string {
  return s.replace(/\D/g, '')
}

/**
 * Проверка контрольной цифры EAN-8 / UPC-A (12) / EAN-13 / GTIN-14.
 * Ловит опечатки при ручном вводе и редкие ошибки распознавания.
 */
export function isValidBarcode(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false
  const digits = code.split('').map(Number)
  const check = digits.pop()!
  let sum = 0
  // Справа налево: веса 3, 1, 3, 1…
  digits.reverse().forEach((d, i) => (sum += d * (i % 2 === 0 ? 3 : 1)))
  return (10 - (sum % 10)) % 10 === check
}
