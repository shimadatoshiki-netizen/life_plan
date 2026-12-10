import { describe, expect, it } from 'vitest'
import { createSampleData } from '../domain/sample.ts'
import { baselineFlows, openingBalances } from './plan.ts'
import { simulate } from './simulate.ts'

describe('シミュレーション', () => {
  const sample = createSampleData()

  it('サンプルの当初計画は、利回り0で積立と黒字だけ増える', () => {
    const base = baselineFlows(sample.templates, sample.items)
    expect(base).toEqual({ income: 320_000, living: 190_000, investment: 100_000, source: 'template' })
    const opening = openingBalances(sample.assets)
    expect(opening).toEqual({
      cash: 1_600_000,
      invested: 3_000_000,
      restricted: 1_400_000,
      flat: 28_000_000,
      debt: 22_000_000,
    })
    const result = simulate({
      asOfMonth: '2026-12',
      assets: sample.assets,
      income: base.income,
      living: base.living,
      investment: base.investment,
      assumptions: { expectedReturnBps: 0, inflationBps: 200 },
      horizonYears: 10,
    })
    expect(result.implemented).toBe(true)
    const end = result.points.at(-1)
    expect(end?.month).toBe('2036-12')
    expect(end?.flat).toBe(28_000_000)
    expect(end?.debt).toBe(22_000_000)
    expect(end?.restricted).toBe(1_400_000)
    expect(end?.cash).toBe(5_200_000)
    expect(end?.invested).toBe(15_000_000)
    expect(end?.net).toBe(27_600_000)
    expect(result.shortfallMonths).toBe(0)
    expect(result.omissions.length).toBeGreaterThan(0)
  })

  it('年12%は月1%の比例で、不足の月も投資を残す', () => {
    const asset = {
      id: 'cash',
      name: '現金',
      category: 'cash' as const,
      accountSystem: 'none' as const,
      scope: 'personal' as const,
      institution: '',
      balance: 100,
      acquisitionCost: 100,
      marketValue: 100,
      liquidity: 'immediate' as const,
      withdrawalNote: '',
      updatedOn: '2026-12-01',
    }
    const short = simulate({
      asOfMonth: '2026-12',
      assets: [asset],
      income: 0,
      living: 500,
      investment: 0,
      assumptions: { expectedReturnBps: 0, inflationBps: 0 },
      horizonYears: 5,
    })
    expect(short.implemented).toBe(true)
    expect(short.shortfallMonths).toBe(60)
    expect(short.points[1]?.invested).toBe(0)
    expect(short.points[1]?.cash).toBe(100 - 500 * 12)

    const grown = simulate({
      asOfMonth: '2026-12',
      assets: [{ ...asset, balance: 0, acquisitionCost: 0, marketValue: 0 }],
      income: 1_000,
      living: 0,
      investment: 1_000,
      assumptions: { expectedReturnBps: 1200, inflationBps: 0 },
      horizonYears: 5,
    })
    expect(grown.points[1]?.invested).toBe(expectedInvested(1_000, 0.01, 12))
    expect(grown.points[1]?.cash).toBe(0)
    expect(grown.shortfallMonths).toBe(0)
  })
})

function expectedInvested(monthly: number, rate: number, months: number): number {
  let invested = 0
  for (let step = 0; step < months; step += 1) invested = Math.round((invested + monthly) * (1 + rate))
  return invested
}
