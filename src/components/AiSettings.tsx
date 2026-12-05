import { useEffect, useState } from 'react'
import { aiProvider, AiError } from '../ai'
import { setSetting } from '../db/db'
import { useSetting } from '../db/hooks'
import { getApiKey, maskKey, removeApiKey, setApiKey } from '../lib/secret'
import { Section } from './ui'

/** Текущий ключ (обновляется после сохранения/удаления). */
export function useApiKey(): string {
  const [key, setKey] = useState(getApiKey)
  useEffect(() => {
    const on = () => setKey(getApiKey())
    window.addEventListener('kbju-key-changed', on)
    return () => window.removeEventListener('kbju-key-changed', on)
  }, [])
  return key
}

export function useAiModel(): string {
  const m = useSetting('aiModel')
  return (m || aiProvider.defaultModel).trim()
}

export default function AiSettings() {
  const key = useApiKey()
  const model = useAiModel()
  const [draft, setDraft] = useState('')
  const [modelDraft, setModelDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  function save() {
    const v = draft.trim()
    if (!v) return setMsg({ ok: false, text: 'Вставьте ключ в поле' })
    if (/\s/.test(v) || v.length < 20) return setMsg({ ok: false, text: 'Похоже, ключ скопирован не полностью или с лишними символами' })
    setApiKey(v)
    setDraft('')
    setMsg({ ok: true, text: 'Ключ сохранён на этом устройстве. Нажмите «Проверить».' })
  }

  async function check() {
    setBusy(true)
    setMsg(null)
    try {
      await aiProvider.check({ apiKey: getApiKey(), model })
      setMsg({ ok: true, text: 'Ключ работает ✓' })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof AiError ? e.message : 'Не удалось проверить ключ. Попробуйте ещё раз.' })
    } finally {
      setBusy(false)
    }
  }

  function remove() {
    if (!confirm('Удалить ключ с этого устройства? Распознавание по фото перестанет работать, пока не добавите ключ снова.')) return
    removeApiKey()
    setMsg({ ok: true, text: 'Ключ удалён' })
  }

  return (
    <>
      <Section
        title="Распознавание по фото (Gemini)"
        footer="Ключ хранится только на этом телефоне: его нет в коде, на GitHub и в резервной копии. Никому его не пересылайте."
      >
        <div className="row">
          <span className="row-label">Ключ</span>
          <span className="row-value">{key ? maskKey(key) : 'не добавлен'}</span>
        </div>
        <label className="row">
          <input
            className={'row-input text' + (draft ? ' secret' : '')}
            type="text"
            name="kbju-ai-key"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            data-1p-ignore
            data-lpignore="true"
            placeholder={key ? 'Вставьте новый ключ, чтобы заменить' : 'Вставьте ключ'}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              setMsg(null)
            }}
          />
        </label>
        <div className="row key-actions">
          <button className="link strong" onClick={save} disabled={!draft.trim()}>
            Сохранить
          </button>
          <button className="link" onClick={check} disabled={!key || busy}>
            {busy ? 'Проверяем…' : 'Проверить'}
          </button>
          <button className="link danger" onClick={remove} disabled={!key}>
            Удалить
          </button>
        </div>
      </Section>
      {msg && <p className={msg.ok ? 'ok-text' : 'error-text'}>{msg.text}</p>}

      <details className="card howto">
        <summary>Как получить бесплатный ключ</summary>
        <ol>
          <li>
            Откройте в Safari <b>aistudio.google.com</b> и войдите в аккаунт Google (нужно быть старше 18 лет).
          </li>
          <li>
            Слева нажмите <b>Get API key</b> → <b>Create API key</b>. Если спросят про проект — создайте новый.
          </li>
          <li>
            <b>Не подключайте оплату (billing)</b> — тогда ключ работает бесплатно и списать с вас ничего не могут.
          </li>
          <li>Скопируйте ключ, откройте это приложение с экрана «Домой», вставьте ключ в поле выше и нажмите «Сохранить», затем «Проверить».</li>
        </ol>
        <p className="muted small">
          Бесплатный тариф: фото обрабатывает Google. Снимайте только еду — без документов и людей. Лимиты запросов видны в AI Studio.
        </p>
      </details>

      <Section
        title="Модель ИИ"
        footer={`По умолчанию — ${aiProvider.defaultModel}. Меняйте, только если Google переименует или отключит модель.`}
      >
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
                await setSetting('aiModel', modelDraft.trim() || aiProvider.defaultModel)
                setModelDraft(null)
              }}
            >
              Сохранить модель
            </button>
            <button
              className="link"
              onClick={async () => {
                await setSetting('aiModel', aiProvider.defaultModel)
                setModelDraft(null)
              }}
            >
              По умолчанию
            </button>
          </div>
        )}
      </Section>
    </>
  )
}
