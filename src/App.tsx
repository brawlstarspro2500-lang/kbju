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

export default function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [assistant, setAssistant] = useState(false)
  const theme = useSetting('theme')
  // Чат живёт, пока открыто приложение (переключение вкладок его не стирает), но не сохраняется.
  const [chat, setChat] = useState<ChatState>(EMPTY_CHAT)

  useEffect(() => {
    const t = theme ?? 'auto'
    if (t === 'auto') document.documentElement.removeAttribute('data-theme')
    else document.documentElement.setAttribute('data-theme', t)
  }, [theme])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab, assistant])

  const go = (t: Tab) => {
    setAssistant(false)
    setTab(t)
  }

  return (
    <div className="app">
      <main className="screen">
        {assistant ? (
          <AssistantScreen chat={chat} setChat={setChat} onBack={() => setAssistant(false)} />
        ) : (
          <>
            {tab === 'home' && <HomeScreen go={go} openAssistant={() => setAssistant(true)} />}
            {tab === 'diary' && <DiaryScreen />}
            {tab === 'scanner' && <ScannerScreen openAssistant={() => setAssistant(true)} />}
            {tab === 'analytics' && <StatsScreen />}
            {tab === 'settings' && <ProfileScreen />}
          </>
        )}
      </main>
      <TabBar tab={tab} onChange={go} />
      <UpdatePrompt />
    </div>
  )
}
