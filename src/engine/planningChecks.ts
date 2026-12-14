import { isYen } from '../domain/money.ts'
import { isMonth, shiftMonth } from '../domain/months.ts'
import { BASE_SCENARIO } from '../domain/scenarios.ts'
import type { AppData } from '../domain/types.ts'
import { scenarioReference } from './decisionPreview.ts'
import { simulate } from './simulate.ts'

export interface LifeAssumptions {
  incomeReduction: number
  inflationPercent: number
  retirementMonth?: string
  afterRetirement?: number
}

export function planningCheck(data: AppData, input: LifeAssumptions, now = new Date()) {
  const reference = scenarioReference(data, BASE_SCENARIO, now)
  const { income, living, investment, cash } = reference
  if (!isYen(income) || !isYen(living) || !isYen(investment) || !isYen(cash)) return { reason: '手取り・生活費・積立・現金残高の記録がそろうと試算できます。' }
  if (!isYen(input.incomeReduction) || input.incomeReduction > income || !Number.isFinite(input.inflationPercent)
    || input.inflationPercent < 0 || input.inflationPercent > 20) return { reason: '月の減収は手取りまで、物価上昇率は年0〜20%で指定してください。' }
  const last = shiftMonth(reference.month, 120)
  if (input.retirementMonth !== undefined || input.afterRetirement !== undefined) {
    if (!input.retirementMonth || !isMonth(input.retirementMonth) || input.retirementMonth <= reference.month
      || input.retirementMonth > last || !isYen(input.afterRetirement)) return { reason: '退職の年月と、その後の年金等を含む月間手取りを指定してください。' }
  }
  const deltas = new Map<string, number>()
  for (let offset = 1; offset <= 120; offset++) {
    const month = shiftMonth(reference.month, offset)
    const retired = input.retirementMonth !== undefined && month >= input.retirementMonth
    const adjustedIncome = retired ? input.afterRetirement! : income - input.incomeReduction
    const inflated = Math.round(living * (1 + input.inflationPercent / 100) ** (offset / 12))
    if (!isYen(inflated) || !Number.isSafeInteger((adjustedIncome - income) - (inflated - living))) {
      return { reason: '試算できる金額の範囲を超えました。' }
    }
    deltas.set(month, (adjustedIncome - income) - (inflated - living))
  }
  const original = simulate({ asOfMonth: reference.month, assets: data.assets, income, living, investment, horizonYears: 10,
    assumptions: { expectedReturnBps: 0, inflationBps: 0 }, monthlyPoints: true })
  const adjusted = simulate({ asOfMonth: reference.month, assets: data.assets, income, living, investment, horizonYears: 10,
    assumptions: { expectedReturnBps: 0, inflationBps: 0 }, monthlyPoints: true, cashChanges: deltas })
  if (!original.implemented || !adjusted.implemented || [...original.points, ...adjusted.points].some(({ cash, net }) =>
    !Number.isSafeInteger(cash) || !Number.isSafeInteger(net))) return { reason: 'この条件では残高を試算できません。' }
  const needed = living + investment
  return { original, adjusted, needed, affordable: income >= investment ? income - investment : null }
}

export function estimateFixedLoan(principal: number, annual: number, years: number) {
  if (!isYen(principal) || !Number.isFinite(annual) || annual < 0 || annual > 20
    || !Number.isInteger(years) || years < 1 || years > 50) return null
  const periods = years * 12
  const monthlyRate = annual / 1200
  const payment = annual === 0 ? principal / periods : principal * monthlyRate / -Math.expm1(-periods * Math.log1p(monthlyRate))
  const total = Math.round(payment * periods)
  const monthly = Math.round(payment)
  return isYen(total) && isYen(monthly) ? { monthly, total } : null
}
