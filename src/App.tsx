import { useEffect, useState } from 'react'
import { useSetting } from './db/hooks'
import DiaryScreen from './screens/DiaryScreen'
import ProductsScreen from './screens/ProductsScreen'
import ProfileScreen from './screens/ProfileScreen'
import StatsScreen from './screens/StatsScreen'
import UpdatePrompt from './components/UpdatePrompt'
import { TabBar, type Tab } from './components/TabBar'

export default function App() {
  const [tab, setTab] = useState<Tab>('diary')
  const theme = useSetting('theme')

  useEffect(() => {
    const t = theme ?? 'auto'
    if (t === 'auto') document.documentElement.removeAttribute('data-theme')
    else document.documentElement.setAttribute('data-theme', t)
  }, [theme])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  return (
    <div className="app">
      <main className="screen">
        {tab === 'diary' && <DiaryScreen onOpenProfile={() => setTab('profile')} />}
        {tab === 'products' && <ProductsScreen />}
        {tab === 'stats' && <StatsScreen />}
        {tab === 'profile' && <ProfileScreen />}
      </main>
      <TabBar tab={tab} onChange={setTab} />
      <UpdatePrompt />
    </div>
  )
}
