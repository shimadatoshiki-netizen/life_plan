import { describe, expect, it } from 'vitest'
import { bucketItems, buildBar, summarizeMonth } from './cashflow.ts'
import { createSampleData } from './sample.ts'

describe('収支', () => {
  const items = createSampleData().items

  it('2026-12 は手取り32万円、生活費19万円、投資10万円、残り3万円', () => {
    const summary = summarizeMonth(items, '2026-12')
    expect(summary.income).toBe(320_000)
    expect(summary.fixed).toBe(110_000)
    expect(summary.variable).toBe(80_000)
    expect(summary.living).toBe(190_000)
    expect(summary.investment).toBe(100_000)
    expect(summary.formationCapacity).toBe(130_000)
    expect(summary.cashRemainder).toBe(30_000)
    expect(summary.shortfall).toBe(0)
    expect(summary.living).toBe(summary.fixed + summary.variable)
  })

  it('2026-10 は旅行で手取りを超え、不足になる', () => {
    const summary = summarizeMonth(items, '2026-10')
    expect(summary.cashRemainder).toBe(-50_000)
    expect(summary.shortfall).toBe(50_000)
    const bar = buildBar(summary)
    expect(bar.incomeRatio).toBeCloseTo(320_000 / 370_000)
    expect(bar.shortfallRatio).toBeCloseTo(50_000 / 370_000)
    expect(bar.segments.some((segment) => segment.key === 'remainder')).toBe(false)
  })

  it('通信費は中の明細をまとめ、合計は内訳の1回分だけ', () => {
    const buckets = bucketItems(items.filter((item) => item.month === '2026-12' && item.kind === 'fixed'))
    const phone = buckets.find((bucket) => bucket.group === '通信費')
    expect(phone?.items.map((item) => item.name)).toEqual(['スマホ', '自宅のネット'])
    expect(phone?.amount).toBe(8_000)
    expect(buckets.filter((bucket) => bucket.group === '')).toHaveLength(2)
    expect(summarizeMonth(items, '2026-12').fixed).toBe(110_000)
  })

  it('黒字の月は基準線が手取りの端にあり、余りを緑の区分にする', () => {
    const bar = buildBar(summarizeMonth(items, '2026-12'))
    expect(bar.incomeRatio).toBe(1)
    expect(bar.segments.at(-1)).toMatchObject({ key: 'remainder', amount: 30_000, label: '残る現金' })
  })
})
