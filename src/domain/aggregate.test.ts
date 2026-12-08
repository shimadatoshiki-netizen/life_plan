import { describe, expect, it } from 'vitest'
import { compareWithPrior, compareWithYearAgo, emergencyMonths, monthSeries, totals } from './aggregate.ts'
import { summarizeMonth } from './cashflow.ts'
import { createSampleData } from './sample.ts'

describe('資産の集計', () => {
  const sample = createSampleData()
  const figure = totals(sample.assets)

  it('サンプルの総資産、純資産、流動資産を分ける', () => {
    expect(figure.assets).toBe(34_000_000)
    expect(figure.liabilities).toBe(22_000_000)
    expect(figure.net).toBe(12_000_000)
    expect(figure.liquid).toBe(1_600_000)
  })

  it('NISA は内訳であり、種類別・口座別の合計は総資産と一致する', () => {
    expect(sample.assets.filter((asset) => asset.accountSystem === 'nisa')).toHaveLength(1)
    expect(figure.nisa).toBe(1_800_000)
    expect(figure.ideco).toBe(900_000)
    expect(figure.byCategory.reduce((sum, group) => sum + group.amount, 0)).toBe(figure.assets)
    expect(figure.byAccount.reduce((sum, group) => sum + group.amount, 0)).toBe(figure.assets)
    expect(figure.assets + figure.nisa).toBe(35_800_000)
  })

  it('推移は過去月を残し、前年が無ければ比較しない', () => {
    const points = monthSeries(sample.snapshots)
    expect(points.at(-1)?.total).toBe(34_000_000)
    expect(points.at(-1)?.net).toBe(12_000_000)
    expect(points.at(-2)?.total).toBe(33_820_000)
    expect(compareWithPrior(points, 'total')?.delta).toBe(180_000)
    expect(compareWithYearAgo(points, 'total')).toBeNull()
  })

  it('生活防衛資金はすぐ使える資産をその月の生活費で割る', () => {
    const living = summarizeMonth(sample.items, '2026-12').living
    expect(emergencyMonths(figure.liquid, living)).toBeCloseTo(1_600_000 / 190_000)
    expect(emergencyMonths(figure.liquid, 0)).toBeNull()
  })
})
