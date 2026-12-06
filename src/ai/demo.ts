// Демо-режим: работает без ключа и интернета, чтобы посмотреть, как всё устроено.
// Все ответы выдуманы и помечены как ДЕМО. Никогда не включается сам — только по выбору в Настройках.
import { tr } from '../i18n'
import type { AssistantConfig, AssistantTools, AssistantTurn } from './assistant'
import { parseFoodJson } from './parse'
import type { DayScoreInput } from './score'
import type { AiCallOptions, AiImage, AiProvider, AiResult } from './types'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function demo(r: AiResult): AiResult {
  return { ...r, demo: true }
}

export const demoProvider: AiProvider = {
  id: 'demo',
  title: tr("Демо (без ИИ)"),
  defaultModel: 'demo',

  async recognize(_image: AiImage, caption: string) {
    await wait(1600)
    return demo(
      parseFoodJson({
        isFood: true,
        dishName: tr("Демо: курица с рисом и овощами"),
        question: caption ? '' : tr("Было ли масло при готовке? (демо-вопрос)"),
        comment: tr("Это демо-ответ: цифры выдуманы."),
        items: [
          { name: tr("Рис отварной"), grams: 180, gramsMin: 140, gramsMax: 220, kcal100: 130, protein100: 2.7, fat100: 0.3, carbs100: 28, fiber100: 0.4, confidence: 'medium' },
          { name: tr("Куриная грудка"), grams: 120, kcal100: 165, protein100: 31, fat100: 3.6, carbs100: 0, fiber100: 0, confidence: 'high' },
          { name: tr("Овощи на пару"), grams: 90, kcal100: 35, protein100: 2, fat100: 0.2, carbs100: 7, fiber100: 2.6, confidence: 'medium' },
        ],
      }),
    )
  },

  async recognizeText(text: string) {
    await wait(900)
    const parts = text.split(/,| и /).map((s) => s.trim()).filter(Boolean).slice(0, 6)
    return demo(
      parseFoodJson({
        isFood: true,
        comment: tr("Это демо-ответ: цифры выдуманы."),
        items: parts.map((p) => ({ name: p.slice(0, 60), grams: 150, kcal100: 150, protein100: 8, fat100: 6, carbs100: 16, fiber100: 1.5, confidence: 'low' })),
      }),
    )
  },

  async scoreDay(input: DayScoreInput) {
    await wait(700)
    return { score: input.items.length ? 72 : 50, summary: tr("ДЕМО: настоящую оценку даст выбранный ИИ."), tips: [tr("Это пример совета.")] }
  },

  async check() {},

  async assistantTurn(history: unknown[], userText: string, tools: AssistantTools, _opts: AiCallOptions, _cfg: AssistantConfig): Promise<AssistantTurn> {
    await wait(600)
    void tools
    const reply = tr('ДЕМО-режим: я не настоящий ИИ. Вы написали: «{q}». Выберите Gemini, Claude или OpenAI в Настройках → ИИ, чтобы получать настоящие ответы.', { q: userText.slice(0, 80) })
    return { reply, history: [...history, { u: userText }, { a: reply }], requests: 0 }
  },
}
