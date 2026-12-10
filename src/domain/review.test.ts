import { describe, expect, it } from 'vitest'
import { configureWidget } from './dashboard.ts'
import { baselineFlows } from '../engine/plan.ts'
import { createSampleData } from './sample.ts'
import { fixedShare, largestCategory, monthsInPeriod, planGaps } from './review.ts'

describe('記録と通常月', () => {
  const sample = createSampleData()
  const baseline = baselineFlows(sample.templates, sample.items)

  it('旅行の月は生活費が通常月より多く、12月は差がない', () => {
    const gaps = planGaps(sample, baseline)
    expect(gaps.find((gap) => gap.month === '2026-10')?.livingGap).toBe(80_000)
    expect(gaps.find((gap) => gap.month === '2026-12')).toMatchObject({ incomeGap: 0, livingGap: 0, investmentGap: 0 })
    expect(gaps.find((gap) => gap.month === '2026-09')?.incomeGap).toBe(-10_000)
  })

  it('いちばん大きい種類は自宅のその他', () => {
    const top = largestCategory(sample)
    expect(top?.key).toBe('other')
    expect(top?.amount).toBe(28_000_000)
    expect(top?.ratio).toBeCloseTo(28_000_000 / 34_000_000)
  })

  it('12月の生活費のうち固定費の割合を出す', () => {
    const share = fixedShare(sample.items, '2026-12')
    expect(share).toMatchObject({ fixed: 110_000, variable: 80_000, living: 190_000 })
    expect(share?.ratio).toBeCloseTo(110_000 / 190_000)
  })

  it('期間は選んだ月か年で絞る', () => {
    const months = ['2025-12', '2026-01', '2026-12']
    expect(monthsInPeriod(months, 'all', '2026-12')).toEqual(months)
    expect(monthsInPeriod(months, 'year', '2026-12')).toEqual(['2026-01', '2026-12'])
    expect(monthsInPeriod(months, 'month', '2026-12')).toEqual(['2026-12'])
  })

  it('表示設定は選んだウィジェットだけ変える', () => {
    const next = configureWidget(sample.dashboard, 'assetTrend', { period: 'month', view: 'table', size: 'sm' })
    expect(next.find((widget) => widget.id === 'assetTrend')).toMatchObject({ period: 'month', view: 'table', size: 'sm' })
    expect(next.find((widget) => widget.id === 'allocation')?.view).toBe('chart')
  })
})
