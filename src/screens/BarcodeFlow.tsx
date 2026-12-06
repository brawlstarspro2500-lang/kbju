import { tr } from '../i18n'
import { useCallback, useState } from 'react'
import { db, type Food } from '../db/db'
import { fetchOff } from '../lib/off'
import ScannerSheet from './ScannerSheet'
import FoodFormSheet, { type FoodPrefill } from './FoodFormSheet'
import Sheet from '../components/Sheet'

type Step =
  | { kind: 'scan' }
  | { kind: 'loading'; code: string }
  | { kind: 'form'; prefill: FoodPrefill; notice: string; noticeKind: 'info' | 'warn' }

/**
 * Штрихкод → свой продукт с этим кодом, иначе Open Food Facts, иначе ручной ввод.
 * Ничего не сохраняется без подтверждения: найденные данные открываются в форме продукта.
 */
export default function BarcodeFlow({ onClose, onFood }: { onClose: () => void; onFood: (food: Food) => void }) {
  const [step, setStep] = useState<Step>({ kind: 'scan' })

  const onCode = useCallback(
    async (code: string) => {
      const own = await db.foods.where('barcode').equals(code).first()
      if (own) {
        onFood(own)
        onClose()
        return
      }
      setStep({ kind: 'loading', code })
      const r = await fetchOff(code)
      if (r.status === 'found') {
        const { incomplete, ...p } = r.product
        setStep({
          kind: 'form',
          // Если данных не хватает — нули не подставляем, чтобы поля остались пустыми и их заполнили с упаковки.
          prefill: incomplete
            ? { name: p.name, brand: p.brand, barcode: p.barcode, source: 'off', ...(p.kcal ? { kcal: p.kcal } : {}), ...(p.protein ? { protein: p.protein } : {}), ...(p.fat ? { fat: p.fat } : {}), ...(p.carbs ? { carbs: p.carbs } : {}) }
            : { ...p, source: 'off' },
          noticeKind: incomplete ? 'warn' : 'info',
          notice: incomplete
            ? tr("Товар найден в Open Food Facts, но КБЖУ там указаны не полностью. Допишите их с упаковки.")
            : tr("Данные из Open Food Facts — открытой базы, которую заполняют люди. Сверьте с упаковкой и сохраните."),
        })
      } else if (r.status === 'not_found') {
        setStep({
          kind: 'form',
          prefill: { barcode: code, source: 'user' },
          noticeKind: 'warn',
          notice: tr("Этого товара нет в Open Food Facts. Введите название и КБЖУ с упаковки — в следующий раз он найдётся по штрихкоду сразу."),
        })
      } else {
        setStep({ kind: 'form', prefill: { barcode: code, source: 'user' }, noticeKind: 'warn', notice: r.message })
      }
    },
    [onClose, onFood],
  )

  if (step.kind === 'scan') return <ScannerSheet onClose={onClose} onCode={onCode} />
  if (step.kind === 'loading')
    return (
      <Sheet title={tr("Штрихкод")} onClose={onClose}>
        <p className="muted center pad">{tr("Ищем товар")} {step.code} {tr("в Open Food Facts…")}</p>
      </Sheet>
    )
  return (
    <FoodFormSheet
      prefill={step.prefill}
      notice={step.notice}
      noticeKind={step.noticeKind}
      onClose={onClose}
      onSaved={async (id) => {
        const f = await db.foods.get(id)
        if (f) onFood(f)
      }}
    />
  )
}
