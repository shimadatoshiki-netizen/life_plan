import { sameCashflowTarget, type CashflowTarget } from '../domain/cashflowTargets.ts'
import { createId } from '../domain/ids.ts'
import { isMonth, shiftMonth } from '../domain/months.ts'
import { activeParts, cashChangesOf, conflictingPart, describeConflict, forecastParts, type AppliedScenarioPart, type ScenarioChange } from '../domain/scenarioParts.ts'
import type { LifeEvent } from '../domain/lifeEvents.ts'
import { availableScenarios } from '../domain/scenarios.ts'
import type { AppData } from '../domain/types.ts'
import { projectScenarioChanges, scenarioReference } from './decisionPreview.ts'
import { HORIZONS } from './plan.ts'
import { approvalBasis } from './scenarioApproval.ts'

export interface EventRequest {
  eventId: string
  scenarioId: string
}

export function prepareEvent(data: AppData, request: EventRequest, now = new Date()) {
  const event = data.lifeEvents.find(({ id }) => id === request.eventId)
  const target = availableScenarios(data).find(({ id }) => id === request.scenarioId)
  if (!event || event.cancelledAt || !target) return { reason: 'イベントと反映先のシナリオを確認してください。' }
  if (data.lifeEvents.some(({ previousId }) => previousId === event.id)) return { reason: '最新の変更案を確認してください。' }
  if (data.eventExecutions.some(({ seriesId }) => seriesId === event.seriesId)) return { reason: '実行記録がある予定です。' }
  if (event.stage !== 'planned') return { reason: '検討中のイベントは、予定として保存してから反映できます。' }
  if (event.amount.kind === 'unknown' || event.timing.kind !== 'month') {
    return { reason: event.monthly ? '月額と開始年月がそろうまで未試算です。変更案で入力できます。'
      : event.onceIncome ? '収入額と適用年月がそろうまで未試算です。変更案で入力できます。'
        : '支出額と適用年月がそろうまで未試算です。変更案で入力できます。' }
  }
  const active = activeParts(data.appliedParts, target.id)
  if (active.some((part) => part.eventId !== undefined
    && data.lifeEvents.find(({ id }) => id === part.eventId)?.seriesId === event.seriesId)) {
    return { reason: 'この予定は同じシナリオに反映済みです。変更案を反映するには、先に既存の部品を取り消してください。' }
  }
  const reference = scenarioReference(data, target.id, now)
  const change = eventChange(event, event.timing.value, event.amount.yen, reference.targets)
  if ('reason' in change) return change
  const month = change.start < reference.earliest ? reference.earliest : change.start
  const horizons = HORIZONS.filter((horizon) => {
    const last = shiftMonth(reference.month, horizon * 12)
    return isMonth(last) && month <= last
  })
  const years = horizons.find((horizon) => !change.end || change.end <= shiftMonth(reference.month, horizon * 12)) ?? horizons.at(-1)
  if (!isMonth(reference.earliest) || !years || (change.end && change.end < month)) {
    return { reason: '適用期間内に試算できる月がありません。基準月より後の年月を確認してください。' }
  }
  const conflict = conflictingPart(active, [change])
  if (conflict) {
    return { reason: `「${change.label}」の置換（${change.start}〜${change.end ?? '終了時期未定'}）は「${conflict.title}」の${describeConflict(conflict)}と対象・期間が重なります。` }
  }
  const projection = projectScenarioChanges(data, reference, years, cashChangesOf(forecastParts(data, target.id)), [change])
  if ('reason' in projection) return projection
  const before = projection.original.find((point) => point.month === month)
  const after = projection.adjusted.find((point) => point.month === month)
  if (!before || !after) return { reason: '適用月を試算できません。' }
  const comparison = { month, cashBefore: before.cash, cashAfter: after.cash, netBefore: before.net, netAfter: after.net }
  const basis = approvalBasis(data, reference, target.revision?.savedOn ?? null, active, true)
  const part = {
    eventId: event.id, scenarioId: target.id, title: event.title, mode: 'cash' as const,
    changes: [change], time: null,
    notes: [event.amount.kind === 'estimate' ? '支出額は概算です。' : '', event.details].filter(Boolean).join('\n'),
    basis, comparison,
  }
  const token = JSON.stringify({ part, event, target, reference, dataset: data.dataset, active, years })
  return { token, part, projection }
}

function eventChange(event: LifeEvent, month: string, amount: number, targets: CashflowTarget[]): ScenarioChange | { reason: string } {
  const base = {
    label: event.title, start: month, change: amount, originalCost: null,
    source: { eventId: event.id, fields: ['amount', 'timing'] },
  }
  const monthly = event.monthly
  if (!monthly) return { ...base, target: event.onceIncome ? 'event-income' : 'event-expense', operation: 'add',
    direction: event.onceIncome ? 'income' : 'expense', end: month }
  if (monthly.end.kind !== 'month' && monthly.end.kind !== 'open') {
    return { reason: '終了年月か、終了時期未定を指定すると試算できます。' }
  }
  const scheduled = {
    ...base, target: 'monthly-cashflow' as const, operation: monthly.operation, direction: monthly.direction,
    end: monthly.end.kind === 'month' ? monthly.end.value : null,
    source: { eventId: event.id, fields: ['amount', 'timing', 'monthly'] },
  }
  if (monthly.operation === 'add') return scheduled
  const ref = monthly.target
  const target = ref && targets.find((item) => sameCashflowTarget(item, ref) && item.direction === monthly.direction)
  if (!ref || !target) return { reason: '置換先を現在の通常月テンプレートで確認できません。変更案で対象項目を選んでください。' }
  return { ...scheduled, label: target.name, change: amount - target.amount,
    itemReplacement: { ref, baseline: target.amount, replacement: amount } }
}

export function approveEvent(data: AppData, request: EventRequest, token: string, now = new Date()):
  { error: string } | { data: AppData } {
  const reviewed = prepareEvent(data, request, now)
  if ('reason' in reviewed) return { error: reviewed.reason }
  if (reviewed.token !== token) return { error: '条件が変わりました。反映前後の試算をやり直してください。' }
  const part: AppliedScenarioPart = { ...reviewed.part, id: createId(), approvedAt: now.toISOString(), cancelledAt: null }
  return { data: { ...data, appliedParts: [part, ...data.appliedParts] } }
}
