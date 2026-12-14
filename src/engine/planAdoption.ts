import { createId } from '../domain/ids.ts'
import type { PlanSnapshot } from '../domain/planRecords.ts'
import { effectiveChanges } from '../domain/scenarioParts.ts'
import { availableScenarios } from '../domain/scenarios.ts'
import type { AppData } from '../domain/types.ts'
import { forecastScenario } from './scenarioComparison.ts'

export function reviewAdoption(data: AppData, scenarioId: string, now = new Date()) {
  const scenario = availableScenarios(data).find(({ id }) => id === scenarioId)
  if (!scenario) return null
  const result = forecastScenario(data, scenarioId, 10, now)
  const { month, source, income, living, investment, expectedReturnBps } = result.reference
  const basis = { month, source, income, living, investment, expectedReturnBps }
  const parts = result.parts.map((part) => ({ id: part.id, title: part.title,
    ...(part.decisionId === undefined ? { eventId: part.eventId } : { decisionId: part.decisionId }),
    conditions: [...effectiveChanges(part).map((change) =>
      `${change.label}　${change.start}〜${change.end ?? '終了時期未定'}　${change.change === null ? '金額未確認' : `${change.change.toLocaleString('ja-JP')}円の差額`}`),
    ...(part.notes ? [part.notes] : [])],
  }))
  const points = 'points' in result ? result.points.map(({ month, cash, net }) => ({ month, cash, net })) : []
  const uncalculated = 'reason' in result ? result.reason : null
  const candidate = { scenarioId, name: scenario.name, basis, parts, points, uncalculated }
  return { candidate, token: JSON.stringify({ candidate, scenario, applied: result.parts, reference: result.reference, previous: data.planSnapshots[0]?.id }) }
}

export function adoptPlan(data: AppData, scenarioId: string, reason: string, token: string, now = new Date()):
  { data: AppData } | { error: string } {
  const review = reviewAdoption(data, scenarioId, now)
  if (!review || review.token !== token) return { error: '条件が変わりました。内容を確認してから採用してください。' }
  const snapshot: PlanSnapshot = { ...structuredClone(review.candidate), id: createId(), adoptedAt: now.toISOString(), reason: reason.trim() }
  return { data: { ...data, planSnapshots: [snapshot, ...data.planSnapshots] } }
}
