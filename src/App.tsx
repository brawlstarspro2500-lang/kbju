import { useEffect, useState } from 'react'
import { useSetting } from './db/hooks'
import TodayScreen from './screens/TodayScreen'
import ProfileScreen from './screens/ProfileScreen'
import UpdatePrompt from './components/UpdatePrompt'
import { TabBar, type Tab } from './components/TabBar'

export default function App() {
  const [tab, setTab] = useState<Tab>('today')
  const theme = useSetting('theme')

  useEffect(() => {
    const t = theme ?? 'auto'
    if (t === 'auto') document.documentElement.removeAttribute('data-theme')
    else document.documentElement.setAttribute('data-theme', t)
  }, [theme])

  return (
    <div className="app">
      <main className="screen">
        {tab === 'today' && <TodayScreen onOpenProfile={() => setTab('profile')} />}
        {tab === 'profile' && <ProfileScreen />}
      </main>
      <TabBar tab={tab} onChange={setTab} />
      <UpdatePrompt />
    </div>
  )
}
