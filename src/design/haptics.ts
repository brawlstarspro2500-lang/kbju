// Тактильная отдача. На Android — вибрация. На iPhone сайтам вибрация недоступна,
// но в iOS 18+ системный переключатель (<input type=checkbox switch>) даёт лёгкий «тик» при нажатии —
// используем его, только в ответ на касание пользователя. Если не поддерживается — молча ничего.

let enabled = true
let label: HTMLLabelElement | null = null

export function setHapticsEnabled(v: boolean) {
  enabled = v
}

function iosSwitch(): HTMLLabelElement {
  if (label) return label
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.setAttribute('switch', '')
  input.id = 'haptic-switch'
  input.style.display = 'none'
  label = document.createElement('label')
  label.htmlFor = input.id
  label.style.display = 'none'
  label.setAttribute('aria-hidden', 'true')
  document.body.append(input, label)
  return label
}

export function haptic(kind: 'light' | 'success' = 'light') {
  if (!enabled) return
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'success' ? [12, 40, 18] : 10)
      return
    }
    if (/iP(hone|ad|od)/.test(navigator.userAgent)) iosSwitch().click()
  } catch {
    /* не поддерживается */
  }
}
