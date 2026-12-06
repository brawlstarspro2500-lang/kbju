import { useEffect, useState } from 'react'
import { useSetting } from './db/hooks'
import HomeScreen from './screens/HomeScreen'
import DiaryScreen from './screens/DiaryScreen'
import ScannerScreen from './screens/ScannerScreen'
import StatsScreen from './screens/StatsScreen'
import ProfileScreen from './screens/ProfileScreen'
import AssistantScreen, { EMPTY_CHAT, type ChatState } from './screens/AssistantScreen'
import UpdatePrompt from './components/UpdatePrompt'
import { TabBar, type Tab } from './components/TabBar'
import { usePrefs } from './settings/prefs'
import { withTransition } from './design/motion'
import { haptic, setHapticsEnabled } from './design/haptics'

const THEME_COLOR: Record<string, string> = { light: '#f3f5f8', dark: '#0a0c11', amoled: '#000000' }

export default function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [assistant, setAssistant] = useState(false)
  const theme = useSetting('theme')
  const prefs = usePrefs()
  // Чат живёт, пока открыто приложение (переключение вкладок его не стирает), но не сохраняется.
  const [chat, setChat] = useState<ChatState>(EMPTY_CHAT)

  useEffect(() => {
    if (theme === undefined) return
    const t = theme ?? 'auto'
    const root = document.documentElement
    if (t === 'auto') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', t)
    try {
      localStorage.setItem('kbju.theme', t)
    } catch {
      /* ничего */
    }
    const dark = t === 'dark' || t === 'amoled' || (t === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', t === 'auto' ? (dark ? THEME_COLOR.dark : THEME_COLOR.light) : THEME_COLOR[t]))
  }, [theme])

  useEffect(() => {
    const root = document.documentElement
    if (prefs.motion === 'system') root.removeAttribute('data-motion')
    else root.setAttribute('data-motion', prefs.motion)
    try {
      localStorage.setItem('kbju.motion', prefs.motion)
    } catch {
      /* ничего */
    }
    setHapticsEnabled(prefs.haptics)
    document.documentElement.lang = prefs.lang
  }, [prefs.motion, prefs.haptics, prefs.lang])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab, assistant])

  const go = (t: Tab) => {
    if (t === tab && !assistant) return
    haptic()
    withTransition(() => {
      setAssistant(false)
      setTab(t)
    })
  }
  const openAssistant = () => {
    haptic()
    withTransition(() => setAssistant(true))
  }

  return (
    <div className="app">
      <main className="screen" key={assistant ? 'assistant' : tab}>
        {assistant ? (
          <AssistantScreen chat={chat} setChat={setChat} onBack={() => withTransition(() => setAssistant(false))} />
        ) : (
          <>
            {tab === 'home' && <HomeScreen go={go} openAssistant={openAssistant} />}
            {tab === 'diary' && <DiaryScreen />}
            {tab === 'scanner' && <ScannerScreen openAssistant={openAssistant} />}
            {tab === 'analytics' && <StatsScreen />}
            {tab === 'settings' && <ProfileScreen />}
          </>
        )}
      </main>
      <TabBar tab={assistant ? null : tab} onChange={go} />
      <UpdatePrompt />
    </div>
  )
}
