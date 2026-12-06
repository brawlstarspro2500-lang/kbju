import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { requestPersistentStorage } from './db/db'
import './styles.css'
import './design/theme.css'

void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Убираем заставку после первой отрисовки (не раньше чем через ~0,7 с, чтобы анимация успела)
const splash = document.getElementById('splash')
if (splash) {
  setTimeout(() => {
    splash.classList.add('out')
    setTimeout(() => splash.remove(), 450)
  }, 700)
}
