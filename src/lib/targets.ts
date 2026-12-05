import type { Profile } from '../db/db'
import { calcTargets, type Macros } from './nutrition'

/** Действующая норма: ручная, если задана, иначе расчётная. */
export function effectiveTargets(p: Profile): Macros {
  return p.manual ?? calcTargets(p)
}
