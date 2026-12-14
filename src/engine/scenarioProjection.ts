import { sameCashflowTarget, type CashflowTarget } from '../domain/cashflowTargets.ts'
import { shiftMonth } from '../domain/months.ts'
import { isYen } from '../domain/money.ts'
import type { ScenarioChange } from '../domain/scenarioParts.ts'

export function scheduledCashChanges(
  start: string,
  months: number,
  base: { income: number; living: number; targets?: CashflowTarget[]; templateLiving?: number | null },
  changes: ScenarioChange[],
): { cashChanges: Map<string, number> } | { reason: string } {
  const cashChanges = new Map<string, number>()
  if (!changes.length) return { cashChanges }
  for (let index = 1; index <= months; index += 1) {
    const month = shiftMonth(start, index)
    let income = base.income
    let living = base.living
    let extra = 0
    for (const change of changes) {
      if (month < change.start || (change.end !== null && month > change.end)) continue
      if (change.change === null) return { reason: '変更額に未確認の金額があります。' }
      const replacement = change.itemReplacement
      if (replacement) {
        const found = base.targets?.find((item) => sameCashflowTarget(item, replacement.ref))
        if (!found || found.direction !== change.direction) {
          return { reason: `「${change.label}」の置換先を現在の通常月テンプレートで確認できません。` }
        }
        if (found.amount !== replacement.baseline) {
          return { reason: `「${change.label}」の基準額が変わりました。部品を確認し、変更案で承認し直してください。` }
        }
        if (change.direction === 'expense' && base.living !== base.templateLiving) {
          return { reason: `「${change.label}」の置換は、シナリオで調整した生活費の内訳が確認できるまで未試算です。` }
        }
      }
      if (change.change === 0) continue
      if (change.operation === 'add') extra += change.direction === 'income' ? change.change : -change.change
      else if (change.direction === 'income') income += change.change
      else {
        if (change.originalCost !== null && change.originalCost > base.living) {
          return { reason: '決定時の住居・関連生活費が現在の生活費全体を超えています。対象範囲を確認してください。' }
        }
        living += change.change
      }
    }
    if (!isYen(income) || !isYen(living)) return { reason: '変更を適用すると手取りまたは生活費が試算できる範囲を超えます。' }
    const delta = (income - base.income) - (living - base.living) + extra
    if (!Number.isSafeInteger(delta)) return { reason: '変更額が試算できる範囲を超えています。' }
    if (delta !== 0) cashChanges.set(month, delta)
  }
  return { cashChanges }
}
