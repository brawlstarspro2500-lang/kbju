import { useState } from 'react'
import { Segmented } from '../components/ui'
import StatsScreen from './StatsScreen'
import HistoryView from './HistoryView'
import FrequentView from './FrequentView'

type View = 'overview' | 'history' | 'frequent'

export default function AnalyticsScreen() {
  const [view, setView] = useState<View>('overview')
  return (
    <>
      <header className="large-title">Аналитика</header>
      <div className="row flat">
        <Segmented<View>
          value={view}
          onChange={setView}
          options={[
            { value: 'overview', label: 'Обзор' },
            { value: 'history', label: 'История' },
            { value: 'frequent', label: 'Частое' },
          ]}
        />
      </div>
      {view === 'overview' && <StatsScreen />}
      {view === 'history' && <HistoryView />}
      {view === 'frequent' && <FrequentView />}
    </>
  )
}
