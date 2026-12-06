import { PROVIDERS } from '../ai/registry'
import { setPrefs, usePrefs, type ProviderId } from '../settings/prefs'
import Sheet from './Sheet'

/** Один раз спрашиваем разрешение отправлять фото выбранному провайдеру ИИ. */
export default function ConsentSheet({ provider, onAllow, onClose }: { provider: ProviderId; onAllow: () => void; onClose: () => void }) {
  const prefs = usePrefs()
  const info = PROVIDERS[provider]
  return (
    <Sheet title="Отправка фото" onClose={onClose}>
      <div className="card">
        <p>
          <b>Фото будет отправлено в {info.title}</b>, чтобы ИИ распознал еду.
        </p>
        <ul className="tips">
          <li>Перед отправкой фото уменьшается, геометка и другие метаданные удаляются.</li>
          <li>Снимайте только еду — без лиц, документов и экранов.</li>
          <li>{info.free ? 'На бесплатном тарифе провайдер может использовать данные для улучшения своих сервисов.' : 'Запрос оплачивается с вашего счёта у провайдера.'}</li>
          <li>На телефоне фото не сохраняется{prefs.saveThumbnails ? ' (кроме маленькой миниатюры — это включено в Настройках)' : ''}.</li>
        </ul>
        <p className="muted small">Разрешение можно отозвать в Настройках → Конфиденциальность.</p>
      </div>
      <div className="actions">
        <button
          className="btn wide"
          onClick={async () => {
            await setPrefs({ photoConsent: { ...prefs.photoConsent, [provider]: true } })
            onAllow()
          }}
        >
          Разрешить и продолжить
        </button>
        <button className="btn wide danger-plain" onClick={onClose}>
          Не сейчас
        </button>
      </div>
    </Sheet>
  )
}
