// Единицы измерения для показа. В базе всё хранится в ккал и граммах.
import { tr } from '../i18n'
import { fmt } from '../lib/num'
import { usePrefs, type EnergyUnit, type MassUnit } from './prefs'

export const KJ_PER_KCAL = 4.184
export const G_PER_OZ = 28.3495

export function energyValue(kcal: number, u: EnergyUnit): number {
  return u === 'kj' ? kcal * KJ_PER_KCAL : kcal
}

export function formatEnergy(kcal: number, u: EnergyUnit): string {
  return `${fmt(energyValue(kcal, u))} ${u === 'kj' ? tr("кДж") : tr("ккал")}`
}

export function formatMass(g: number, u: MassUnit): string {
  return u === 'oz' ? `${fmt(g / G_PER_OZ, 1)} ${tr('унц.')}` : `${fmt(g)} ${tr('г')}`
}

export function useUnits() {
  const p = usePrefs()
  return {
    energyUnit: p.energyUnit,
    energyLabel: p.energyUnit === 'kj' ? tr("кДж") : tr("ккал"),
    energy: (kcal: number) => formatEnergy(kcal, p.energyUnit),
    energyNum: (kcal: number) => fmt(energyValue(kcal, p.energyUnit)),
    mass: (g: number) => formatMass(g, p.massUnit),
  }
}
