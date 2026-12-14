import { isCashflowTargetRef, sameCashflowTarget, type CashflowTargetRef } from './cashflowTargets.ts'
import type { DecisionImpact, ImpactFlow } from './decisionImpact.ts'
import type { LifeEvent } from './lifeEvents.ts'
import { formatSignedYen, isYen } from './money.ts'
import { isMonth, shiftMonth } from './months.ts'
import type { AppData, Scenario } from './types.ts'
import type { HorizonYears } from '../engine/plan.ts'

export interface PartPeriod {
  start: string
  end: string
  oneTimeMonth: string
  years: HorizonYears
}

const TARGETS = ['take-home', 'housing-living', 'moving-cost', 'event-expense', 'event-income', 'monthly-cashflow'] as const
type PartTarget = (typeof TARGETS)[number]

export interface ScenarioChange extends Omit<ImpactFlow, 'frequency' | 'source'> {
  source: ImpactFlow['source'] | { eventId: string; fields: string[] }
  target: PartTarget
  operation: 'replace' | 'add'
  start: string
  end: string | null
  originalCost: number | null
  itemReplacement?: { ref: CashflowTargetRef; baseline: number; replacement: number }
}

export interface ApprovalBasis {
  calculationVersion: 1
  source: string
  month: string
  revisionDay: string | null
  income: number | null
  living: number | null
  investment: number | null
  expectedReturnBps: number
  confirmedUnapplied: boolean
  opening: { cash: number; invested: number; restricted: number; flat: number; debt: number }
  activePartIds: string[]
}

interface ScenarioPart {
  id: string
  scenarioId: string
  title: string
  mode: 'cash' | 'note'
  changes: ScenarioChange[]
  time: DecisionImpact['time']
  notes: string
  basis: ApprovalBasis
  approvedAt: string
  cancelledAt: string | null
  copiedFromPartId?: string
  copiedAt?: string
  scheduleShift?: { months: number; approvedAt: string }
  comparison: { month: string; cashBefore: number; cashAfter: number; netBefore: number; netAfter: number } | null
}

export type AppliedScenarioPart = ScenarioPart & (
  | { decisionId: string; optionId: string; eventId?: never }
  | { eventId: string; decisionId?: never; optionId?: never }
)

export function impactChanges(impact: DecisionImpact, period: PartPeriod): ScenarioChange[] {
  return impact.flows.map(({ frequency, ...flow }) => {
    const once = frequency === 'once'
    return {
      ...flow,
      target: once ? 'moving-cost' : flow.direction === 'income' ? 'take-home' : 'housing-living',
      operation: once ? 'add' : 'replace',
      start: once ? period.oneTimeMonth : period.start,
      end: once ? period.oneTimeMonth : period.end || null,
      originalCost: !once && flow.direction === 'expense' ? impact.recordedHousingCost : null,
    }
  })
}

export function activeParts(parts: AppliedScenarioPart[], scenarioId: string): AppliedScenarioPart[] {
  return parts.filter((part) => part.scenarioId === scenarioId && part.cancelledAt === null)
}

export function forecastParts(data: AppData, scenarioId: string): AppliedScenarioPart[] {
  const executed = new Set(data.eventExecutions.map(({ seriesId }) => seriesId))
  const finished = new Set(data.lifeEvents.filter(({ seriesId }) => executed.has(seriesId)).map(({ id }) => id))
  return activeParts(data.appliedParts, scenarioId).filter((part) => part.eventId === undefined || !finished.has(part.eventId))
}

export function cashChangesOf(parts: AppliedScenarioPart[]): ScenarioChange[] {
  return parts.filter(({ mode }) => mode === 'cash').flatMap(effectiveChanges)
}

export function effectiveChanges(part: AppliedScenarioPart): ScenarioChange[] {
  const delta = part.scheduleShift?.months ?? 0
  return delta === 0 ? part.changes : part.changes.map((change) => ({
    ...change, start: shiftMonth(change.start, delta), end: change.end === null ? null : shiftMonth(change.end, delta),
  }))
}

export function isOneTimeChange(change: ScenarioChange): boolean {
  return change.target === 'moving-cost' || change.target === 'event-expense' || change.target === 'event-income'
}

export function conflictingPart(parts: AppliedScenarioPart[], changes: ScenarioChange[]): AppliedScenarioPart | undefined {
  return parts.find((part) => part.mode === 'cash' && effectiveChanges(part).some((left) =>
    changes.some((right) => left.operation === 'replace' && right.operation === 'replace'
      && replacementsOverlap(left, right)
      && (left.end === null || right.start <= left.end) && (right.end === null || left.start <= right.end))))
}

export function describeConflict(part: AppliedScenarioPart): string {
  return effectiveChanges(part).filter(({ operation }) => operation === 'replace').map((change) =>
    `${change.label}（${change.start}〜${change.end ?? '終了時期未定'}、月額差 ${change.change === null ? '未確認' : formatSignedYen(change.change)}）`
  ).join('、')
}

function replacementsOverlap(left: ScenarioChange, right: ScenarioChange): boolean {
  if (left.direction !== right.direction) return false
  const a = left.itemReplacement
  const b = right.itemReplacement
  if (a && b) return sameCashflowTarget(a.ref, b.ref)
  // Legacy deltas came from aggregate assumptions. Their exact component rows are unknown.
  if (a) return right.change !== 0
  if (b) return left.change !== 0
  return left.change !== 0 && right.change !== 0 && left.target === right.target
}

export function parseAppliedParts(value: unknown, scenarios: Scenario[], decisions: AppData['decisions'], events: LifeEvent[] = []): AppliedScenarioPart[] | null {
  if (!Array.isArray(value) || !value.every(isPart)) return null
  if (new Set(value.map(({ id }) => id)).size !== value.length) return null
  const byDecision = new Map(decisions.map((decision) => [decision.id, decision]))
  const byEvent = new Map(events.map((event) => [event.id, event]))
  const byScenario = new Map(scenarios.map((scenario) => [scenario.id, scenario]))
  const byPart = new Map(value.map((part) => [part.id, part]))
  const active: AppliedScenarioPart[] = []
  for (const part of value) {
    const scenario = byScenario.get(part.scenarioId)
    const event = part.eventId === undefined ? undefined : byEvent.get(part.eventId)
    if (!scenario) return null
    if (part.eventId !== undefined) {
      const change = part.changes[0]
      if (!event || (event.cancelledAt !== null && part.cancelledAt === null)
        || event.stage !== 'planned' || event.amount.kind === 'unknown' || event.timing.kind !== 'month'
        || part.mode !== 'cash' || part.time !== null || part.changes.length !== 1 || !change
        || !matchesEventChange(event, change, part.comparison?.month)) return null
    } else if (part.decisionId === undefined || byDecision.get(part.decisionId)?.selectedId !== part.optionId) return null
    if (part.copiedFromPartId !== undefined) {
      const parent = byPart.get(part.copiedFromPartId)
      if (!parent || parent.scenarioId !== scenario.copiedFromId
        || parent.eventId !== part.eventId || parent.decisionId !== part.decisionId
        || parent.optionId !== part.optionId || parent.approvedAt !== part.approvedAt) return null
    }
    if (part.changes.some(({ source, target }) => 'eventId' in source
      ? (target !== 'event-expense' && target !== 'event-income' && target !== 'monthly-cashflow') || source.eventId !== part.eventId
      : target === 'event-expense' || target === 'event-income' || target === 'monthly-cashflow' || source.decisionId !== part.decisionId || source.optionId !== part.optionId)) return null
    if (part.time && (part.time.source.decisionId !== part.decisionId || part.time.source.optionId !== part.optionId)) return null
    if (part.cancelledAt !== null) continue
    const sameScenario = activeParts(active, part.scenarioId)
    if (sameScenario.some((other) => event
      ? other.eventId !== undefined && byEvent.get(other.eventId)?.seriesId === event.seriesId
      : other.decisionId === part.decisionId)
      || (part.mode === 'cash' && conflictingPart(sameScenario, effectiveChanges(part)))) return null
    active.push(part)
  }
  return value
}

function matchesEventChange(event: LifeEvent, change: ScenarioChange, comparisonMonth: string | undefined): boolean {
  if (event.amount.kind === 'unknown' || event.timing.kind !== 'month' || event.timing.value !== change.start) return false
  if (event.kind !== 'monthly-cashflow') {
    return change.target === (event.kind === 'one-time-income' ? 'event-income' : 'event-expense') && change.change === event.amount.yen && comparisonMonth === change.start
  }
  const monthly = event.monthly
  if (!monthly || change.target !== 'monthly-cashflow' || change.direction !== monthly.direction || change.operation !== monthly.operation
    || !comparisonMonth || comparisonMonth < change.start || (change.end !== null && comparisonMonth > change.end)) return false
  if (monthly.end.kind === 'month' ? change.end !== monthly.end.value : monthly.end.kind !== 'open' || change.end !== null) return false
  if (monthly.operation === 'add') return change.change === event.amount.yen
  return !!monthly.target && !!change.itemReplacement && sameCashflowTarget(monthly.target, change.itemReplacement.ref)
    && change.itemReplacement.replacement === event.amount.yen
}

function isPart(value: unknown): value is AppliedScenarioPart {
  if (!record(value) || !texts(value, 'id', 'scenarioId', 'title', 'notes')
    || (value.eventId === undefined ? !texts(value, 'decisionId', 'optionId')
      : typeof value.eventId !== 'string' || value.decisionId !== undefined || value.optionId !== undefined)
    || !timestamp(value.approvedAt) || (value.cancelledAt !== null && !timestamp(value.cancelledAt))
    || !isBasis(value.basis) || !Array.isArray(value.changes) || !value.changes.every(isChange)
    || (value.scheduleShift !== undefined && !validShift(value.scheduleShift, value.changes))
    || (value.copiedFromPartId === undefined ? value.copiedAt !== undefined
      : typeof value.copiedFromPartId !== 'string' || !timestamp(value.copiedAt))) return false
  const time = value.time
  if (time !== null && (!record(time) || !texts(time, 'unit') || !isSource(time.source)
    || ![time.before, time.after].every((hours) => hours === null || isYen(hours)))) return false
  if (value.mode === 'note') return value.comparison === null
  const comparison = value.comparison
  return value.mode === 'cash' && value.changes.length > 0 && value.changes.every(({ change }) => change !== null)
    && isYen(value.basis.income) && isYen(value.basis.living) && isYen(value.basis.investment)
    && new Set(value.changes.map(({ target }) => target)).size === value.changes.length
    && record(comparison) && validMonth(comparison.month)
    && [comparison.cashBefore, comparison.cashAfter, comparison.netBefore, comparison.netAfter].every(Number.isSafeInteger)
}

function isChange(value: unknown): value is ScenarioChange {
  if (!record(value) || !texts(value, 'label') || !(isSource(value.source) || (record(value.source) && typeof value.source.eventId === 'string'
      && value.source.decisionId === undefined && value.source.optionId === undefined && strings(value.source.fields))) || !validMonth(value.start)
    || (value.end !== null && (!validMonth(value.end) || value.end < value.start))
    || (value.change !== null && !Number.isSafeInteger(value.change))
    || (value.originalCost !== null && !isYen(value.originalCost))) return false
  if (value.target !== 'monthly-cashflow' && value.itemReplacement !== undefined) return false
  switch (value.target) {
    case 'monthly-cashflow': return isMonthlyChange(value)
    case 'take-home': return value.operation === 'replace' && value.direction === 'income'
    case 'housing-living': return value.operation === 'replace' && value.direction === 'expense'
    case 'event-income': return value.operation === 'add' && value.direction === 'income' && value.end === value.start
      && value.originalCost === null && isYen(value.change)
    case 'event-expense': return value.operation === 'add' && value.direction === 'expense' && value.end === value.start
      && value.originalCost === null && isYen(value.change)
    case 'moving-cost': return value.operation === 'add' && value.direction === 'expense' && value.end === value.start
      && (value.change === null || isYen(value.change))
    default: return false
  }
}

function validShift(value: unknown, changes: ScenarioChange[]): boolean {
  if (!changes.length || !record(value) || typeof value.months !== 'number' || !Number.isInteger(value.months)
    || Math.abs(value.months) > 120 || !timestamp(value.approvedAt)) return false
  const months = value.months
  return changes.every(({ start, end }) => isMonth(shiftMonth(start, months)) && (end === null || isMonth(shiftMonth(end, months))))
}

function isMonthlyChange(value: Record<string, unknown>): boolean {
  if ((value.direction !== 'income' && value.direction !== 'expense') || value.originalCost !== null) return false
  if (value.operation === 'add') return isYen(value.change) && value.itemReplacement === undefined
  const item = value.itemReplacement
  return value.operation === 'replace' && record(item) && isCashflowTargetRef(item.ref)
    && isYen(item.baseline) && isYen(item.replacement) && value.change === item.replacement - item.baseline
}

function isBasis(value: unknown): value is ApprovalBasis {
  if (!record(value) || value.calculationVersion !== 1 || !texts(value, 'source') || !validMonth(value.month)
    || (value.revisionDay !== null && typeof value.revisionDay !== 'string')
    || ![value.income, value.living, value.investment].every((amount) => amount === null || isYen(amount))
    || !isYen(value.expectedReturnBps) || value.expectedReturnBps > 2000
    || typeof value.confirmedUnapplied !== 'boolean' || !strings(value.activePartIds)) return false
  const opening = value.opening
  return record(opening) && [opening.cash, opening.invested, opening.restricted, opening.flat, opening.debt].every(isYen)
}

function isSource(value: unknown): boolean {
  return record(value) && texts(value, 'decisionId', 'optionId') && value.eventId === undefined && strings(value.fields)
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function texts(value: Record<string, unknown>, ...keys: string[]): boolean {
  return keys.every((key) => typeof value[key] === 'string')
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function validMonth(value: unknown): value is string {
  return typeof value === 'string' && isMonth(value)
}

function timestamp(value: unknown): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}
