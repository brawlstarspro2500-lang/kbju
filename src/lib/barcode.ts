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

/**
 * UPC-E (8 цифр, короткий код на мелких американских упаковках) → UPC-A (12 цифр).
 * Контрольная цифра у UPC-E считается от развёрнутого UPC-A, поэтому проверять нужно после развёртки.
 */
export function upcEtoA(upce: string): string | null {
  if (!/^[01]\d{7}$/.test(upce)) return null
  const ns = upce[0]
  const d = upce.slice(1, 7)
  const check = upce[7]
  const last = d[5]
  let body: string
  if (last <= '2') body = d[0] + d[1] + last + '0000' + d[2] + d[3] + d[4]
  else if (last === '3') body = d[0] + d[1] + d[2] + '00000' + d[3] + d[4]
  else if (last === '4') body = d[0] + d[1] + d[2] + d[3] + '00000' + d[4]
  else body = d[0] + d[1] + d[2] + d[3] + d[4] + '0000' + last
  return ns + body + check
}

/**
 * Приводит распознанный код к виду, в котором он хранится в базах (EAN-13),
 * и проверяет контрольную цифру. null — код неверный.
 */
export function normalizeScanned(text: string, format: 'UPC_E' | 'UPC_A' | 'EAN_8' | 'EAN_13' | string): string | null {
  let code = cleanBarcode(text)
  if (format === 'UPC_E') {
    const a = upcEtoA(code)
    if (!a) return null
    code = a
  }
  if (code.length === 12) code = '0' + code // UPC-A → EAN-13
  return isValidBarcode(code) ? code : null
}
