import { createId, nowIso } from './ids.ts'

export const AXES = ['money', 'time', 'values', 'experience'] as const
export const AXIS_LABEL = { money: 'お金', time: '時間', values: '価値観', experience: '経験' }

export interface DecisionOption {
  id: string
  title: string
  axes: Record<(typeof AXES)[number], string>
}

export interface DecisionComparison {
  themeId: string
  title: string
  hope: string
  premise: string
  inputs: Record<string, string>
  insights: { question: string; answer: string }[]
  conditions: { label: string; value: string }[]
  options: DecisionOption[]
}

export interface DecisionRecord {
  id: string
  previousId: string | null
  recordedAt: string
  selectedId: string | null
  reason: string
  reviewWhen: string
  comparison: DecisionComparison
}

export function createDecision(
  comparison: DecisionComparison,
  outcome: Pick<DecisionRecord, 'previousId' | 'selectedId' | 'reason' | 'reviewWhen'>,
): DecisionRecord {
  return { ...outcome, id: createId(), recordedAt: nowIso(), comparison: structuredClone(comparison) }
}

export function parseDecisions(value: unknown): DecisionRecord[] | null {
  if (!Array.isArray(value) || !value.every(isDecision)) return null
  const byId = new Map(value.map((decision) => [decision.id, decision]))
  if (byId.size !== value.length) return null
  for (const [index, decision] of value.entries()) {
    if (decision.previousId === null) continue
    const previous = byId.get(decision.previousId)
    if (!previous || previous.comparison.themeId !== decision.comparison.themeId || value.indexOf(previous) <= index) return null
  }
  return value
}

function isDecision(value: unknown): value is DecisionRecord {
  if (!isRecord(value) || !strings(value, 'id', 'recordedAt', 'reason', 'reviewWhen')) return false
  if (!value.id || !Number.isFinite(Date.parse(String(value.recordedAt)))) return false
  if (value.previousId !== null && typeof value.previousId !== 'string') return false
  const comparison = value.comparison
  if (!isRecord(comparison) || !strings(comparison, 'themeId', 'title', 'hope', 'premise')) return false
  if (!isRecord(comparison.inputs) || !Object.values(comparison.inputs).every((input) => typeof input === 'string')) return false
  if (!rows(comparison.insights, 'question', 'answer') || !rows(comparison.conditions, 'label', 'value')) return false
  const options = comparison.options
  if (!Array.isArray(options) || options.length < 2 || !options.every(isOption)) return false
  if (new Set(options.map((option) => option.id)).size !== options.length) return false
  return value.selectedId === null || options.some((option) => option.id === value.selectedId)
}

function isOption(value: unknown): value is DecisionOption {
  return isRecord(value) && strings(value, 'id', 'title')
    && isRecord(value.axes) && strings(value.axes, ...AXES)
}

function rows(value: unknown, ...keys: string[]): boolean {
  return Array.isArray(value) && value.every((row) => isRecord(row) && strings(row, ...keys))
}

function strings(value: Record<string, unknown>, ...keys: string[]): boolean {
  return keys.every((key) => typeof value[key] === 'string')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
