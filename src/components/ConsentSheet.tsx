import { tr } from '../i18n'
import { PROVIDERS } from '../ai/registry'
import { setPrefs, usePrefs, type ProviderId } from '../settings/prefs'
import Sheet from './Sheet'

/** Один раз спрашиваем разрешение отправлять фото выбранному провайдеру ИИ. */
export default function ConsentSheet({ provider, onAllow, onClose }: { provider: ProviderId; onAllow: () => void; onClose: () => void }) {
  const prefs = usePrefs()
  const info = PROVIDERS[provider]
  return (
    <Sheet title={tr("Отправка фото")} onClose={onClose}>
      <div className="card">
        <p>
          <b>{tr("Фото будет отправлено в")} {info.title}</b>{tr(", чтобы ИИ распознал еду.")}
        </p>
        <ul className="tips">
          <li>{tr("Перед отправкой фото уменьшается, геометка и другие метаданные удаляются.")}</li>
          <li>{tr("Снимайте только еду — без лиц, документов и экранов.")}</li>
          <li>{info.free ? tr("На бесплатном тарифе провайдер может использовать данные для улучшения своих сервисов.") : tr("Запрос оплачивается с вашего счёта у провайдера.")}</li>
          <li>{tr("На телефоне фото не сохраняется")}{prefs.saveThumbnails ? tr(" (кроме маленькой миниатюры — это включено в Настройках)") : ''}.</li>
        </ul>
        <p className="muted small">{tr("Разрешение можно отозвать в Настройках → Конфиденциальность.")}</p>
      </div>
      <div className="actions">
        <button
          className="btn wide"
          onClick={async () => {
            await setPrefs({ photoConsent: { ...prefs.photoConsent, [provider]: true } })
            onAllow()
          }}
        >
          {tr("Разрешить и продолжить")}
        </button>
        <button className="btn wide danger-plain" onClick={onClose}>
          {tr("Не сейчас")}
        </button>
      </div>
    </Sheet>
  )
}
