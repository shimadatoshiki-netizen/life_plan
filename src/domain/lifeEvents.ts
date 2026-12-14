import { isCashflowTargetRef, type CashDirection, type CashflowTargetRef } from './cashflowTargets.ts'
import { createId } from './ids.ts'
import { isYen } from './money.ts'
import { isMonth } from './months.ts'
import type { AppData } from './types.ts'

export interface MonthlyCashflowInput {
  direction: CashDirection
  operation: 'add' | 'replace'
  target: CashflowTargetRef | null
  end: { kind: 'month' | 'year'; value: string } | { kind: 'unknown' | 'open' }
}

export interface LifeEventInput {
  title: string
  details: string
  stage: 'considering' | 'planned'
  amount: { kind: 'confirmed' | 'estimate'; yen: number } | { kind: 'unknown' }
  timing: { kind: 'month' | 'year'; value: string } | { kind: 'unknown' }
  monthly?: MonthlyCashflowInput
  onceIncome?: true
}

export interface LifeEvent extends LifeEventInput {
  kind: 'one-time-expense' | 'one-time-income' | 'monthly-cashflow'
  id: string
  seriesId: string
  previousId: string | null
  createdAt: string
  cancelledAt: string | null
}

export function saveLifeEvent(data: AppData, input: LifeEventInput, previousId: string | null, now = new Date()) {
  const previous = data.lifeEvents.find(({ id }) => id === previousId)
  if (previousId !== null && (!previous || previous.cancelledAt || data.lifeEvents.some((event) => event.previousId === previousId))) {
    return { error: '最新のイベントから変更案を作成してください。' }
  }
  if (input.monthly?.end.kind === 'month' && input.timing.kind === 'month' && input.monthly.end.value < input.timing.value) {
    return { error: '終了年月は開始年月以降にしてください。' }
  }
  if (previous && data.eventExecutions.some(({ seriesId }) => seriesId === previous.seriesId)) return { error: '実行済みの予定です。' }
  const id = createId()
  const event: LifeEvent = { ...input, kind: input.monthly ? 'monthly-cashflow' : input.onceIncome ? 'one-time-income' : 'one-time-expense', title: input.title.trim(), id, seriesId: previous?.seriesId ?? id,
    previousId, createdAt: now.toISOString(), cancelledAt: null }
  if (!isEvent(event)) return { error: '名称、支出額、適用時期を確認してください。' }
  return { data: { ...data, lifeEvents: [event, ...data.lifeEvents] } }
}

export function cancelLifeEvent(data: AppData, id: string, now = new Date()) {
  const event = data.lifeEvents.find((item) => item.id === id && item.cancelledAt === null)
  if (event && data.eventExecutions.some(({ seriesId }) => seriesId === event.seriesId)) return { error: '実行済みの予定です。' }
  if (!event) return { error: '有効なイベントが見つかりません。' }
  if (data.appliedParts.some((part) => part.eventId === id && part.cancelledAt === null)) {
    return { error: '反映済みのシナリオから部品を取り消してから、予定を取り消してください。' }
  }
  return { data: { ...data, lifeEvents: data.lifeEvents.map((item) =>
    item.id === id ? { ...item, cancelledAt: now.toISOString() } : item) } }
}

export function parseLifeEvents(value: unknown): LifeEvent[] | null {
  if (!Array.isArray(value) || !value.every(isEvent)) return null
  const byId = new Map(value.map((event) => [event.id, event]))
  if (byId.size !== value.length) return null
  const revised = new Set<string>()
  for (const event of value) {
    if (event.previousId === null) {
      if (event.seriesId !== event.id) return null
      continue
    }
    const previous = byId.get(event.previousId)
    if (!previous || previous.seriesId !== event.seriesId || revised.has(event.previousId)) return null
    revised.add(event.previousId)
    const seen = new Set([event.id])
    let ancestor: LifeEvent | undefined = previous
    while (ancestor) {
      if (seen.has(ancestor.id)) return null
      seen.add(ancestor.id)
      ancestor = ancestor.previousId === null ? undefined : byId.get(ancestor.previousId)
    }
  }
  return value
}

function isEvent(value: unknown): value is LifeEvent {
  if (!record(value) || (value.kind !== 'one-time-expense' && value.kind !== 'one-time-income' && value.kind !== 'monthly-cashflow') || typeof value.id !== 'string' || !value.id || typeof value.seriesId !== 'string'
    || (value.previousId !== null && typeof value.previousId !== 'string') || typeof value.title !== 'string'
    || !value.title.trim() || typeof value.details !== 'string' || !timestamp(value.createdAt)
    || (value.cancelledAt !== null && !timestamp(value.cancelledAt))
    || (value.stage !== 'considering' && value.stage !== 'planned')) return false
  const { amount, timing, monthly } = value
  return record(amount) && (amount.kind === 'unknown' ? !Object.hasOwn(amount, 'yen')
    : (amount.kind === 'confirmed' || amount.kind === 'estimate') && isYen(amount.yen))
    && isTiming(timing) && (value.kind === 'one-time-income' ? value.onceIncome === true : value.onceIncome === undefined)
    && (value.kind === 'monthly-cashflow' ? isMonthly(monthly, timing) : monthly === undefined)
}

function isTiming(value: unknown): value is LifeEventInput['timing'] {
  return record(value) && (value.kind === 'unknown' ? !Object.hasOwn(value, 'value')
    : typeof value.value === 'string' && (value.kind === 'month' ? isMonth(value.value)
      : value.kind === 'year' && isMonth(`${value.value}-01`)))
}

function isMonthly(value: unknown, start: LifeEventInput['timing']): boolean {
  if (!record(value) || (value.direction !== 'income' && value.direction !== 'expense')
    || (value.operation !== 'add' && value.operation !== 'replace')
    || (value.operation === 'add' ? value.target !== null : value.target !== null && !isCashflowTargetRef(value.target))) return false
  const end = value.end
  if (record(end) && end.kind === 'open') return !Object.hasOwn(end, 'value')
  return isTiming(end) && (start.kind !== 'month' || end.kind !== 'month' || start.value <= end.value)
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function timestamp(value: unknown): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}
