import { useEffect, useState } from 'react'
import { useSetting } from './db/hooks'
import HomeScreen from './screens/HomeScreen'
import DiaryScreen from './screens/DiaryScreen'
import ScannerScreen from './screens/ScannerScreen'
import AnalyticsScreen from './screens/AnalyticsScreen'
import ProfileScreen from './screens/ProfileScreen'
import AssistantScreen, { EMPTY_CHAT, type ChatState } from './screens/AssistantScreen'
import UpdatePrompt from './components/UpdatePrompt'
import { TabBar, type Tab } from './components/TabBar'
import { mergePrefs, usePrefs } from './settings/prefs'
import { withTransition } from './design/motion'
import { haptic, setHapticsEnabled } from './design/haptics'
import { todayStr } from './lib/date'
import { useToday } from './lib/useToday'
import { currentLang, switchLang } from './i18n'

const THEME_COLOR: Record<string, string> = { light: '#f3f5f8', dark: '#0a0c11', amoled: '#000000' }

export default function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [assistant, setAssistant] = useState(false)
  // Дата, открытая в Дневнике (сохраняется при переключении вкладок).
  const [diaryDate, setDiaryDate] = useState(todayStr())
  const { today } = useToday()
  const [shownToday, setShownToday] = useState(today)
  // Наступил новый день, пока приложение «спало»: если в Дневнике был «сегодня» — переключаем на новый.
  if (today !== shownToday) {
    setShownToday(today)
    if (diaryDate === shownToday) setDiaryDate(today)
  }
  const theme = useSetting('theme')
  const prefs = usePrefs()
  // Язык берём из того же запроса, что и признак «загружено», — иначе возможна гонка двух запросов.
  const rawPrefs = useSetting('prefs')
  const prefsLoaded = rawPrefs !== undefined
  const savedLang = mergePrefs(rawPrefs).lang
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
    // Язык хранится и в настройках (переносится копией), и для быстрого старта — в localStorage.
    if (prefsLoaded && savedLang !== currentLang()) switchLang(savedLang)
    document.documentElement.lang = prefs.lang
  }, [prefs.motion, prefs.haptics, prefs.lang, prefsLoaded, savedLang])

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
            {tab === 'home' && (
              <HomeScreen
                go={go}
                openAssistant={openAssistant}
                openDay={(d) => {
                  setDiaryDate(d)
                  go('diary')
                }}
              />
            )}
            {tab === 'diary' && <DiaryScreen date={diaryDate} setDate={setDiaryDate} />}
            {tab === 'scanner' && <ScannerScreen openAssistant={openAssistant} />}
            {tab === 'analytics' && <AnalyticsScreen />}
            {tab === 'settings' && <ProfileScreen />}
          </>
        )}
      </main>
      <TabBar tab={assistant ? null : tab} onChange={go} />
      <UpdatePrompt />
    </div>
  )
}
