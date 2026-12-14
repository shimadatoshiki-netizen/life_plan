import { cashflowTargets, normalTemplate } from '../domain/cashflowTargets.ts'
import type { DecisionImpact } from '../domain/decisionImpact.ts'
import { forecastParts, cashChangesOf, conflictingPart, describeConflict, impactChanges, type PartPeriod, type ScenarioChange } from '../domain/scenarioParts.ts'
import { isYen } from '../domain/money.ts'
import { currentMonth, isMonth, latestMonth, shiftMonth } from '../domain/months.ts'
import type { AppData } from '../domain/types.ts'
import { availableScenarios } from '../domain/scenarios.ts'
import { baselineFlows, isHorizon, openingBalances, PLAN_SCENARIO_ID, type PlanPoint } from './plan.ts'
import { simulate } from './simulate.ts'
import { scheduledCashChanges } from './scenarioProjection.ts'

export function scenarioReference(data: AppData, variant: string, now = new Date()) {
  const month = latestMonth(data.items.map((item) => item.month), currentMonth(now))
  const template = normalTemplate(data.templates)
  const rows = template?.items ?? data.items.filter((item) => item.month === month)
  const totals = baselineFlows(data.templates, data.items)
  const scenario = availableScenarios(data).find(({ id }) => id === (variant === 'revision' ? PLAN_SCENARIO_ID : variant))
  const saved = scenario?.revision ?? null
  const monthStartingNext = shiftMonth(month, 1)
  return {
    month,
    earliest: monthStartingNext,
    suggestedStart: currentMonth(now) > monthStartingNext ? currentMonth(now) : monthStartingNext,
    source: template ? `通常月「${template.name}」` : rows.length ? `${month}の収支明細` : '収支の記録なし',
    sourceIncludesSuggestions: !template && data.items.some((item) => item.month === month && item.status === 'suggested'),
    scenarioId: scenario?.id ?? null,
    usesRevision: saved !== null,
    targets: cashflowTargets(data.templates),
    templateLiving: template ? totals.living : null,
    income: rows.some(({ kind }) => kind === 'income') ? totals.income : null,
    living: saved?.living ?? (rows.some(({ kind }) => kind === 'fixed' || kind === 'variable') ? totals.living : null),
    investment: saved?.investment ?? (rows.some(({ kind }) => kind === 'investment') ? totals.investment : null),
    expectedReturnBps: saved?.assumptions.expectedReturnBps ?? 0,
    cash: data.assets.some(({ category, liquidity }) => category !== 'liability' && liquidity === 'immediate')
      ? openingBalances(data.assets).cash : null,
  }
}

type PreviewProjection = { reason: string } | { original: PlanPoint[]; adjusted: PlanPoint[] }

export function validatePartPeriod(reference: ReturnType<typeof scenarioReference>, impact: DecisionImpact, period: PartPeriod): string | null {
  const { start, end, oneTimeMonth, years } = period
  const last = shiftMonth(reference.month, years * 12)
  if (!isHorizon(years) || !isMonth(reference.earliest) || !isMonth(last)) return '基準月または試算期間が範囲外です。'
  if (!impact.flows.length) return null
  if (!isMonth(start) || start < reference.earliest || start > last || (end && (!isMonth(end) || end < start))) {
    return `開始月は ${reference.earliest} から ${last} の間で指定し、終了月は開始月以降にしてください。`
  }
  if (impact.flows.some(({ frequency }) => frequency === 'once')
    && (!isMonth(oneTimeMonth) || oneTimeMonth < reference.earliest || oneTimeMonth > last)) {
    return `一時費用の発生月は ${reference.earliest} から ${last} の間で指定してください。`
  }
  return null
}

export function projectDecision(
  data: AppData,
  reference: ReturnType<typeof scenarioReference>,
  impact: DecisionImpact,
  period: PartPeriod,
  baselineConfirmed: boolean,
): PreviewProjection {
  const { income, living, investment, cash } = reference
  if (!isYen(income) || !isYen(living) || !isYen(investment) || !isYen(cash)) {
    return { reason: '基準の手取り・生活費・積立・すぐ使える資産に未確認の項目があります。' }
  }
  if (impact.flows.some(({ change }) => change === null)) {
    return { reason: '判断時に確かめていない金額があるため、変更後の推移は未試算です。' }
  }
  if (impact.flows.some(({ change }) => change !== 0) && !baselineConfirmed) {
    return { reason: '比較するシナリオに変更が含まれていないかを確認してください。' }
  }
  const invalidPeriod = validatePartPeriod(reference, impact, period)
  if (invalidPeriod) return { reason: invalidPeriod }
  const active = reference.scenarioId ? forecastParts(data, reference.scenarioId) : []
  const decisionId = impact.flows[0]?.source.decisionId
  if (decisionId && active.some((part) => part.decisionId === decisionId)) {
    return { reason: 'この判断は選んだ修正案に反映済みです。反映済みの部品を確認してください。' }
  }
  const candidate = impactChanges(impact, period)
  const conflict = conflictingPart(active, candidate)
  if (conflict) return { reason: `「${conflict.title}」の${describeConflict(conflict)}と対象・期間が重なります。期間や部品を見直してください。` }
  return projectScenarioChanges(data, reference, period.years, cashChangesOf(active), candidate)
}

export function projectScenarioChanges(data: AppData, reference: ReturnType<typeof scenarioReference>,
  years: PartPeriod['years'], existing: ScenarioChange[], candidate: ScenarioChange[]): PreviewProjection {
  const { income, living, investment, cash } = reference
  if (!isYen(income) || !isYen(living) || !isYen(investment) || !isYen(cash)) {
    return { reason: '基準の手取り・生活費・積立・すぐ使える資産に未確認の項目があります。' }
  }
  const originalSchedule = scheduledCashChanges(reference.month, years * 12, { income, living, targets: reference.targets, templateLiving: reference.templateLiving }, existing)
  if ('reason' in originalSchedule) return originalSchedule
  const adjustedSchedule = scheduledCashChanges(reference.month, years * 12, { income, living, targets: reference.targets, templateLiving: reference.templateLiving }, [...existing, ...candidate])
  if ('reason' in adjustedSchedule) return adjustedSchedule
  const input = {
    asOfMonth: reference.month, assets: data.assets, income, living, investment,
    horizonYears: years, monthlyPoints: true,
    assumptions: { expectedReturnBps: reference.expectedReturnBps, inflationBps: 0 },
  }
  const original = simulate({ ...input, cashChanges: originalSchedule.cashChanges })
  const adjusted = simulate({ ...input, cashChanges: adjustedSchedule.cashChanges })
  if (!original.implemented || !adjusted.implemented) return { reason: original.reason || adjusted.reason }
  if ([...original.points, ...adjusted.points].some(({ cash, net, assets }) => ![cash, net, assets].every(Number.isSafeInteger))) {
    return { reason: '残高が試算できる金額の範囲を超えています。' }
  }
  return { original: original.points, adjusted: adjusted.points }
}
