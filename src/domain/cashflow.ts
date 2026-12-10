import type { CashflowItem, CashflowKind } from './types.ts'
import { isMonth, yearOf } from './months.ts'

export interface CashflowSummary {
  income: number
  fixed: number
  variable: number
  investment: number
  living: number
  formationCapacity: number
  cashRemainder: number
  shortfall: number
}

export interface BarSegment {
  key: 'fixed' | 'variable' | 'investment' | 'remainder'
  amount: number
  label: string
}

export interface BarModel {
  scale: number
  incomeRatio: number
  segments: BarSegment[]
  shortfall: number
  shortfallRatio: number
}

const empty = (): CashflowSummary => ({
  income: 0,
  fixed: 0,
  variable: 0,
  investment: 0,
  living: 0,
  formationCapacity: 0,
  cashRemainder: 0,
  shortfall: 0,
})

export function summarize(items: CashflowItem[]): CashflowSummary {
  const summary = empty()
  for (const item of items) summary[item.kind] += item.amount
  summary.living = summary.fixed + summary.variable
  summary.formationCapacity = summary.income - summary.living
  summary.cashRemainder = summary.income - summary.living - summary.investment
  summary.shortfall = summary.cashRemainder < 0 ? -summary.cashRemainder : 0
  return summary
}

export function itemsInMonth(items: CashflowItem[], month: string): CashflowItem[] {
  return items.filter((item) => item.month === month)
}

export function summarizeMonth(items: CashflowItem[], month: string): CashflowSummary {
  return summarize(itemsInMonth(items, month))
}

export function buildBar(summary: CashflowSummary): BarModel {
  const used = summary.fixed + summary.variable + summary.investment
  const scale = Math.max(summary.income, used, 1)
  const segments: BarSegment[] = []
  if (summary.fixed > 0) segments.push({ key: 'fixed', amount: summary.fixed, label: '固定費' })
  if (summary.variable > 0) segments.push({ key: 'variable', amount: summary.variable, label: '変動費' })
  if (summary.investment > 0) segments.push({ key: 'investment', amount: summary.investment, label: '投資・積立' })
  if (summary.cashRemainder > 0) segments.push({ key: 'remainder', amount: summary.cashRemainder, label: '残る現金' })
  return {
    scale,
    incomeRatio: summary.income / scale,
    segments,
    shortfall: summary.shortfall,
    shortfallRatio: summary.shortfall / scale,
  }
}

export interface MonthSummary {
  month: string
  summary: CashflowSummary
}

export function monthsOf(items: CashflowItem[]): string[] {
  return [...new Set(items.map((item) => item.month))].filter(isMonth).sort()
}

export function summarizeYear(items: CashflowItem[], year: number): MonthSummary[] {
  return monthsOf(items)
    .filter((month) => yearOf(month) === year)
    .map((month) => ({ month, summary: summarizeMonth(items, month) }))
}

export function sumRemainders(months: MonthSummary[]): number {
  return months.reduce((total, month) => total + month.summary.cashRemainder, 0)
}

export function sumField(months: MonthSummary[], field: CashflowKind | 'living'): number {
  return months.reduce((total, month) => total + month.summary[field], 0)
}

export interface CashflowBucket {
  id: string
  group: string
  items: CashflowItem[]
  amount: number
}

export function bucketItems(items: CashflowItem[]): CashflowBucket[] {
  const buckets: CashflowBucket[] = []
  for (const item of items) {
    const group = item.group.trim()
    if (group === '') {
      buckets.push({ id: item.id, group: '', items: [item], amount: item.amount })
      continue
    }
    const existing = buckets.find((bucket) => bucket.group === group)
    if (existing) {
      existing.items.push(item)
      existing.amount += item.amount
      continue
    }
    buckets.push({ id: `group:${group}`, group, items: [item], amount: item.amount })
  }
  return buckets
}
