// Единая точка входа для ИИ. Чтобы сменить провайдера — поменяйте его здесь.
import { gemini } from './gemini'
export const aiProvider = gemini
export * from './types'
