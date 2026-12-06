import { tr } from '../i18n'
import { useState } from 'react'
import { AiError } from '../ai'
import { PROVIDERS, setModel, useAi, useKey, useModel } from '../ai/registry'
import { getApiKey, maskKey, removeApiKey, setApiKey } from '../lib/secret'
import { setPrefs, usePrefs, type ProviderId } from '../settings/prefs'
import { Section, Segmented, Toggle } from './ui'

const HOWTO: Record<Exclude<ProviderId, 'demo'>, string[]> = {
  gemini: [
    tr("Откройте в Safari aistudio.google.com и войдите в аккаунт Google (нужно быть старше 18 лет)."),
    tr("Нажмите Get API key → Create API key. Если спросят про проект — создайте новый."),
    tr("Не подключайте оплату (billing) — тогда ключ работает бесплатно и списать с вас ничего не могут."),
    tr("Скопируйте ключ, вставьте его в поле выше, нажмите «Сохранить», затем «Проверить»."),
  ],
  claude: [
    tr("Откройте platform.claude.com, войдите или зарегистрируйтесь, пополните баланс (это платно)."),
    tr("Сразу поставьте маленький месячный лимит трат (Settings → Limits) — например, $5."),
    tr("API keys → Create key. Скопируйте ключ и вставьте его выше, затем «Сохранить» и «Проверить»."),
  ],
  openai: [
    tr("Откройте platform.openai.com, войдите, пополните баланс (это платно)."),
    tr("Сразу поставьте маленький лимит трат в разделе Limits — например, $5."),
    tr("API keys → Create new secret key. Вставьте ключ выше, затем «Сохранить» и «Проверить»."),
  ],
}

/** Настройки → ИИ: провайдер, ключ, модель, конфиденциальность. */
export default function AiSettings() {
  const prefs = usePrefs()
  const id = prefs.aiProvider
  const info = PROVIDERS[id]
  const key = useKey(id)
  const model = useModel(id)
  const ai = useAi()
  const [draft, setDraft] = useState('')
  const [modelDraft, setModelDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  function pick(p: ProviderId) {
    setDraft('')
    setModelDraft(null)
    setMsg(null)
    void setPrefs({ aiProvider: p })
  }

  function save() {
    const v = draft.trim()
    if (!v) return setMsg({ ok: false, text: tr("Вставьте ключ в поле") })
    if (/\s/.test(v) || v.length < 20) return setMsg({ ok: false, text: tr("Похоже, ключ скопирован не полностью или с лишними символами") })
    setApiKey(v, id)
    setDraft('')
    setMsg({ ok: true, text: tr("Ключ сохранён на этом устройстве. Нажмите «Проверить».") })
  }

  async function check() {
    setBusy(true)
    setMsg(null)
    try {
      await ai.check()
      setMsg({ ok: true, text: id === 'demo' ? tr("Демо-режим работает ✓") : tr("Ключ работает ✓") })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof AiError ? e.message : tr("Не удалось проверить ключ. Попробуйте ещё раз.") })
    } finally {
      setBusy(false)
    }
  }

  function remove() {
    if (!confirm(tr('Удалить ключ {p} с этого устройства?', { p: info.title }))) return
    removeApiKey(id)
    setMsg({ ok: true, text: tr("Ключ удалён") })
  }

  return (
    <>
      <Section title={tr("ИИ: распознавание, помощник, оценка дня")} footer={info.note}>
        <div className="row">
          <Segmented<ProviderId>
            value={id}
            onChange={pick}
            options={[
              { value: 'gemini', label: 'Gemini' },
              { value: 'claude', label: 'Claude' },
              { value: 'openai', label: 'OpenAI' },
              { value: 'demo', label: tr("Демо") },
            ]}
          />
        </div>
        {id !== 'demo' && (
          <>
            <div className="row">
              <span className="row-label">{tr("Ключ")} {info.title}</span>
              <span className="row-value">{key ? maskKey(key) : tr("не добавлен")}</span>
            </div>
            <label className="row">
              <input
                className={'row-input text' + (draft ? ' secret' : '')}
                type="text"
                name={`kbju-ai-key-${id}`}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                data-1p-ignore
                data-lpignore="true"
                placeholder={key ? tr("Вставьте новый ключ, чтобы заменить") : tr("Вставьте ключ")}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value)
                  setMsg(null)
                }}
              />
            </label>
          </>
        )}
        <div className="row key-actions">
          {id !== 'demo' && (
            <button className="link strong" onClick={save} disabled={!draft.trim()}>
              {tr("Сохранить")}
            </button>
          )}
          <button className="link" onClick={check} disabled={(id !== 'demo' && !getApiKey(id)) || busy}>
            {busy ? tr("Проверяем…") : tr("Проверить")}
          </button>
          {id !== 'demo' && (
            <button className="link danger" onClick={remove} disabled={!key}>
              {tr("Удалить")}
            </button>
          )}
        </div>
      </Section>
      {msg && <p className={msg.ok ? 'ok-text' : 'error-text'}>{msg.text}</p>}

      {id !== 'demo' && (
        <details className="card howto">
          <summary>{tr("Как получить ключ")} {info.title}</summary>
          <ol>
            {HOWTO[id].map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <p className="muted small">
            {tr("Ключ хранится только на этом телефоне: его нет в коде, на GitHub и в резервной копии. Никому его не пересылайте. Технически его могут")}
            {tr("прочитать другие ваши сайты на том же адресе GitHub Pages — поэтому для платных ключей обязателен лимит трат.")}
          </p>
        </details>
      )}

      {id !== 'demo' && (
        <Section title={tr("Модель")} footer={tr('По умолчанию — {m}. Меняйте, если провайдер переименует модель или вы хотите другую.', { m: info.provider.defaultModel })}>
          <label className="row">
            <input
              className="row-input text"
              type="text"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              value={modelDraft ?? model}
              onChange={(e) => setModelDraft(e.target.value)}
            />
          </label>
          {modelDraft !== null && modelDraft.trim() !== model && (
            <div className="row key-actions">
              <button
                className="link strong"
                onClick={async () => {
                  await setModel(id, modelDraft)
                  setModelDraft(null)
                }}
              >
                {tr("Сохранить модель")}
              </button>
              <button
                className="link"
                onClick={async () => {
                  await setModel(id, info.provider.defaultModel)
                  setModelDraft(null)
                }}
              >
                {tr("По умолчанию")}
              </button>
            </div>
          )}
        </Section>
      )}

      <Section
        title={tr("Конфиденциальность")}
        footer={tr("Фото отправляются выбранному провайдеру только после вашего разрешения (спросим один раз). Помощник видит ваш дневник только если включено «Доступ к дневнику».")}
      >
        <Toggle label={tr("Доступ помощника к дневнику")} checked={prefs.diaryAccess} onChange={(v) => setPrefs({ diaryAccess: v })} />
        <Toggle label={tr("Сохранять миниатюры фото")} checked={prefs.saveThumbnails} onChange={(v) => setPrefs({ saveThumbnails: v })} />
        {Object.keys(prefs.photoConsent).length > 0 && (
          <div className="row">
            <button className="link danger" onClick={() => setPrefs({ photoConsent: {} })}>
              {tr("Отозвать разрешения на отправку фото")}
            </button>
          </div>
        )}
      </Section>
    </>
  )
}
