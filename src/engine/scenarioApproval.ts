import { decisionImpact } from '../domain/decisionImpact.ts'
import { createId, nowIso } from '../domain/ids.ts'
import { todayIso } from '../domain/months.ts'
import { isYen } from '../domain/money.ts'
import { activeParts, conflictingPart, describeConflict, impactChanges, type AppliedScenarioPart, type ApprovalBasis, type PartPeriod } from '../domain/scenarioParts.ts'
import type { AppData, ScenarioTrack } from '../domain/types.ts'
import { availableScenarios } from '../domain/scenarios.ts'
import { projectDecision, scenarioReference, validatePartPeriod } from './decisionPreview.ts'
import { openingBalances, PLAN_SCENARIO_ID } from './plan.ts'

export interface PartRequest {
  decisionId: string
  target: 'revision' | 'create'
  scenarioId?: string
  mode: AppliedScenarioPart['mode']
  period: PartPeriod
  confirmedBaseline: boolean
}

type PartDraft = Omit<Extract<AppliedScenarioPart, { decisionId: string }>, 'id' | 'approvedAt' | 'cancelledAt'>

export function preparePart(data: AppData, request: PartRequest, now = new Date()):
  { reason: string } | { token: string; part: PartDraft } {
  const decision = data.decisions.find(({ id }) => id === request.decisionId)
  const impact = decision && decisionImpact(decision)
  if (!impact) return { reason: '選択済みの判断を確認できません。' }
  const targets = availableScenarios(data)
  const target = request.target === 'revision' ? targets.find(({ id }) => id === (request.scenarioId ?? PLAN_SCENARIO_ID)) : undefined
  const revision = target?.revision
  if (request.target === 'revision' ? !target : targets.some((scenario) => scenario.revision !== null || scenario.id !== PLAN_SCENARIO_ID)) {
    return { reason: '反映先が変わりました。反映先と試算を確認してください。' }
  }
  const active = target ? activeParts(data.appliedParts, target.id) : []
  if (active.some(({ decisionId }) => decisionId === request.decisionId)) {
    return { reason: 'この判断は同じ修正案に反映済みです。' }
  }
  const reference = scenarioReference(data, target?.id ?? 'base', now)
  if (request.target === 'create' && (!isYen(reference.living) || !isYen(reference.investment))) {
    return { reason: '修正案を作るには生活費と積立が必要です。シナリオ画面で先に修正案を保存してください。' }
  }
  const invalidPeriod = validatePartPeriod(reference, impact, request.period)
  if (invalidPeriod) return { reason: invalidPeriod }
  const changes = impactChanges(impact, request.period)
  let comparison: PartDraft['comparison'] = null
  if (request.mode === 'cash') {
    if (!changes.some(({ change }) => change !== null && change !== 0)) return { reason: '反映できる金額差がありません。前提メモとして残せます。' }
    const conflict = conflictingPart(active, changes)
    if (conflict) return { reason: `「${conflict.title}」の${describeConflict(conflict)}と対象・期間が重なります。` }
    const projection = projectDecision(data, reference, impact, request.period, request.confirmedBaseline)
    if ('reason' in projection) return projection
    const before = projection.original.at(-1)!
    const after = projection.adjusted.at(-1)!
    comparison = { month: before.month, cashBefore: before.cash, cashAfter: after.cash, netBefore: before.net, netAfter: after.net }
  }
  const basis = approvalBasis(data, reference, revision?.savedOn ?? null, active, request.confirmedBaseline)
  const notes = [impact.option.axes.values, impact.option.axes.experience, impact.unresolvedCondition,
    ...impact.dependencies.map(({ question, answer }) => `${question} ${answer.trim() || '未確認'}`)]
    .filter(Boolean).join('\n')
  const part: PartDraft = {
    scenarioId: target?.id ?? PLAN_SCENARIO_ID, decisionId: request.decisionId, optionId: impact.option.id,
    mode: request.mode, title: impact.option.title, changes, time: impact.time, notes, basis, comparison,
  }
  const token = JSON.stringify({ part, request, decision, target, dataset: data.dataset, active })
  return { token, part }
}

export function approvalBasis(data: AppData, reference: ReturnType<typeof scenarioReference>,
  revisionDay: string | null, active: AppliedScenarioPart[], confirmed: boolean): ApprovalBasis {
  return {
    calculationVersion: 1,
    source: reference.source,
    month: reference.month,
    revisionDay,
    income: reference.income,
    living: reference.living,
    investment: reference.investment,
    expectedReturnBps: reference.expectedReturnBps,
    confirmedUnapplied: confirmed,
    opening: openingBalances(data.assets),
    activePartIds: active.map(({ id }) => id),
  }
}

export function approvePart(data: AppData, request: PartRequest, reviewedToken: string, now = new Date()):
  { error: string } | { data: AppData } {
  const reviewed = preparePart(data, request, now)
  if ('reason' in reviewed) return { error: reviewed.reason }
  if (reviewed.token !== reviewedToken) {
    return { error: '確認後に基準条件が変わりました。反映内容をもう一度確認してください。' }
  }
  const part = { ...structuredClone(reviewed.part), id: createId(), approvedAt: nowIso(now), cancelledAt: null }
  let scenarios = data.scenarios
  if (request.target === 'create') {
    if (!isYen(part.basis.living) || !isYen(part.basis.investment)) return { error: '修正案の基準に未確認の金額があります。' }
    const revision: ScenarioTrack = {
      savedOn: todayIso(now), reason: '判断の反映先として作成', living: part.basis.living, investment: part.basis.investment,
      assumptions: { expectedReturnBps: part.basis.expectedReturnBps, inflationBps: 0 },
    }
    const existing = data.scenarios.find(({ id }) => id === PLAN_SCENARIO_ID)
    if (existing && !existing.archivedAt) {
      scenarios = data.scenarios.map((scenario) => scenario.id === PLAN_SCENARIO_ID ? { ...scenario, revision } : scenario)
    } else {
      if (existing) part.scenarioId = createId()
      scenarios = [...data.scenarios, { id: part.scenarioId, name: 'いまのプラン', parts: [], original: null, latest: null, revision }]
    }
  }
  return { data: { ...data, scenarios, appliedParts: [part, ...data.appliedParts] } }
}

export function cancelPart(data: AppData, id: string, now = new Date()):
  { error: string } | { data: AppData } {
  const target = data.appliedParts.find((part) => part.id === id && part.cancelledAt === null)
  if (!target || !availableScenarios(data).some(({ id }) => id === target.scenarioId)) {
    return { error: '有効な変更部品が見つかりません。' }
  }
  return { data: { ...data, appliedParts: data.appliedParts.map((part) =>
    part.id === id ? { ...part, cancelledAt: nowIso(now) } : part) } }
}
