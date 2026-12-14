import { saveItem } from './actions.ts'
import { createId } from './ids.ts'
import { isYen } from './money.ts'
import { currentMonth, isMonth } from './months.ts'
import type { AppData } from './types.ts'

export interface PlanSnapshot {
  id: string
  scenarioId: string
  name: string
  reason: string
  adoptedAt: string
  basis: { month: string; source: string; income: number | null; living: number | null; investment: number | null; expectedReturnBps: number }
  parts: { id: string; title: string; conditions: string[]; decisionId?: string; eventId?: string }[]
  points: { month: string; cash: number; net: number }[]
  uncalculated: string | null
}

export interface EventExecution {
  eventId: string
  seriesId: string
  month: string
  amount: number
  itemId: string | null
  recordedAt: string
}

export function recordEventExecution(data: AppData, request: { eventId: string; month: string; amount: number; post: boolean }, now = new Date()) {
  const event = data.lifeEvents.find(({ id }) => id === request.eventId)
  if (!event || event.cancelledAt || event.stage !== 'planned' || event.kind === 'monthly-cashflow'
      || data.lifeEvents.some(({ previousId }) => previousId === event.id)) return { error: '最新の一時収支の予定を確認してください。' }
  if (!isMonth(request.month) || request.month > currentMonth(now) || !isYen(request.amount)) {
    return { error: '実行年月は今月以前、実際の金額は0以上の整数で指定してください。' }
  }
  if (data.eventExecutions.some(({ seriesId }) => seriesId === event.seriesId)) return { error: 'この予定は実行記録を保存済みです。' }
  const itemId = request.post ? createId() : null
  const result = itemId ? saveItem(data, { id: itemId, month: request.month, name: event.title, group: '', kind: event.onceIncome ? 'income' : 'variable',
    amount: request.amount, status: 'confirmed', source: 'manual', scope: 'personal' }) : { ok: true as const, data }
  if (!result.ok) return { error: result.error }
  const execution = { eventId: event.id, seriesId: event.seriesId, month: request.month, amount: request.amount, itemId, recordedAt: now.toISOString() }
  return { data: { ...result.data, eventExecutions: [execution, ...data.eventExecutions] } }
}

export function parsePlanSnapshots(value: unknown, data: AppData): PlanSnapshot[] | null {
  if (!Array.isArray(value) || new Set(value.map((item) => item?.id)).size !== value.length) return null
  for (const plan of value) {
    if (!record(plan) || !strings(plan, ['id', 'scenarioId', 'name', 'reason']) || !timestamp(plan.adoptedAt)
      || !data.scenarios.some(({ id }) => id === plan.scenarioId) || !record(plan.basis)
      || !month(plan.basis.month) || typeof plan.basis.source !== 'string'
      || ![plan.basis.income, plan.basis.living, plan.basis.investment].every((v) => v === null || isYen(v))
      || !isYen(plan.basis.expectedReturnBps) || plan.basis.expectedReturnBps > 2000
      || !Array.isArray(plan.parts) || !plan.parts.every((part: unknown) => validPlanPart(part, plan.scenarioId, data))
      || !Array.isArray(plan.points) || !plan.points.every((point: unknown) => record(point)
        && month(point.month) && Number.isSafeInteger(point.cash) && Number.isSafeInteger(point.net))
      || (plan.uncalculated === null ? plan.points.length < 2 : typeof plan.uncalculated !== 'string' || plan.points.length !== 0)) return null
  }
  return value
}

export function parseEventExecutions(value: unknown, data: AppData): EventExecution[] | null {
  if (!Array.isArray(value) || new Set(value.map((item) => item?.seriesId)).size !== value.length) return null
  const items = value.flatMap((item) => item?.itemId ? [item.itemId] : [])
  if (new Set(items).size !== items.length) return null
  return value.every((item) => record(item) && month(item.month) && isYen(item.amount)
    && timestamp(item.recordedAt) && (item.itemId === null || typeof item.itemId === 'string')
    && data.lifeEvents.some((event) => event.id === item.eventId && event.seriesId === item.seriesId
      && event.kind !== 'monthly-cashflow' && event.stage === 'planned' && event.cancelledAt === null)) ? value : null
}

function validPlanPart(value: unknown, scenarioId: unknown, data: AppData) {
  return record(value) && strings(value, ['id', 'title']) && Array.isArray(value.conditions) && value.conditions.every((condition) => typeof condition === 'string')
    && data.appliedParts.some((part) => part.id === value.id
    && part.scenarioId === scenarioId && part.decisionId === value.decisionId && part.eventId === value.eventId)
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
function strings(value: Record<string, unknown>, keys: string[]) {
  return keys.every((key) => typeof value[key] === 'string')
}
function timestamp(value: unknown) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}
function month(value: unknown) {
  return typeof value === 'string' && isMonth(value)
}
