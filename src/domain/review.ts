import { totals } from './aggregate.ts'
import { itemsInMonth, summarize, summarizeMonth, type CashflowSummary } from './cashflow.ts'
import type { AppData, AssetCategory, WidgetPeriod } from './types.ts'

export interface MonthGap {
  month: string
  income: number
  living: number
  investment: number
  incomeGap: number
  livingGap: number
  investmentGap: number
}

export function monthsInPeriod(months: string[], period: WidgetPeriod, selected: string): string[] {
  if (period === 'year') return months.filter((month) => month.slice(0, 4) === selected.slice(0, 4))
  if (period === 'month') return months.filter((month) => month === selected)
  return months
}

export function planGaps(data: AppData, baseline: Pick<CashflowSummary, 'income' | 'living' | 'investment'>): MonthGap[] {
  const months = [...new Set(data.items.map((item) => item.month))].sort()
  return months.map((month) => {
    const summary = summarizeMonth(data.items, month)
    return {
      month,
      income: summary.income,
      living: summary.living,
      investment: summary.investment,
      incomeGap: summary.income - baseline.income,
      livingGap: summary.living - baseline.living,
      investmentGap: summary.investment - baseline.investment,
    }
  })
}

export function largestCategory(data: AppData): { key: AssetCategory; amount: number; ratio: number } | null {
  const figure = totals(data.assets)
  const top = [...figure.byCategory].sort((a, b) => b.amount - a.amount)[0]
  if (!top || figure.assets <= 0) return null
  return { key: top.key, amount: top.amount, ratio: top.amount / figure.assets }
}

export function fixedShare(items: AppData['items'], month: string): { fixed: number; variable: number; living: number; ratio: number } | null {
  const summary = summarize(itemsInMonth(items, month))
  if (summary.living <= 0) return null
  return { fixed: summary.fixed, variable: summary.variable, living: summary.living, ratio: summary.fixed / summary.living }
}
