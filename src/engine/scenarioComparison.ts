import { isYen } from '../domain/money.ts'
import { forecastParts, cashChangesOf } from '../domain/scenarioParts.ts'
import { BASE_SCENARIO } from '../domain/scenarios.ts'
import type { AppData } from '../domain/types.ts'
import { scenarioReference } from './decisionPreview.ts'
import type { HorizonYears } from './plan.ts'
import { scheduledCashChanges } from './scenarioProjection.ts'
import { simulate } from './simulate.ts'

export function forecastScenario(data: AppData, scenarioId: string, horizonYears: HorizonYears, now: Date) {
  const reference = scenarioReference(data, scenarioId, now)
  const parts = reference.scenarioId ? forecastParts(data, reference.scenarioId) : []
  const base = { reference, parts }
  if (scenarioId !== BASE_SCENARIO && !reference.scenarioId) return { ...base, reason: '比較できるシナリオが見つかりません。' }
  const { income, living, investment, cash, month } = reference
  if (!isYen(income) || !isYen(living) || !isYen(investment) || !isYen(cash)) {
    return { ...base, reason: '手取り・生活費・積立・現金残高のいずれかが未確認です。' }
  }
  const applied = scheduledCashChanges(month, horizonYears * 12, { income, living, targets: reference.targets, templateLiving: reference.templateLiving }, cashChangesOf(parts))
  if ('reason' in applied) return { ...base, reason: applied.reason }
  const result = simulate({
    asOfMonth: month, assets: data.assets, income, living, investment, horizonYears,
    assumptions: { expectedReturnBps: reference.expectedReturnBps, inflationBps: 0 },
    monthlyPoints: true, cashChanges: applied.cashChanges,
  })
  if (!result.implemented) return { ...base, reason: result.reason }
  if (result.points.some(({ cash, net }) => !Number.isSafeInteger(cash) || !Number.isSafeInteger(net))) {
    return { ...base, reason: '残高が試算できる範囲を超えています。' }
  }
  return { ...base, points: result.points }
}
