import { describe, expect, it } from 'vitest'
import {
  applyTemplate,
  bulkUpdate,
  confirmMonth,
  copyMonth,
  insertRecurring,
} from './actions.ts'
import { createSampleData } from './sample.ts'

describe('入力の重複防止', () => {
  const sample = createSampleData()

  it('明細がある月へのコピーは拒否し、空の月へは候補として入れる', () => {
    expect(copyMonth(sample, '2026-11', '2026-12').ok).toBe(false)
    const copied = copyMonth(sample, '2026-12', '2026-08')
    expect(copied.ok).toBe(true)
    if (!copied.ok) return
    const created = copied.data.items.filter((item) => item.month === '2026-08')
    expect(created).toHaveLength(8)
    expect(created.every((item) => item.status === 'suggested' && item.source === 'copied')).toBe(true)
    expect(copied.data.items.filter((item) => item.month === '2026-12').every((item) => item.status === 'confirmed')).toBe(true)
    expect(copyMonth(copied.data, '2026-12', '2026-08').ok).toBe(false)
    const confirmed = confirmMonth(copied.data, '2026-08')
    expect(confirmed.ok).toBe(true)
    if (!confirmed.ok) return
    expect(confirmed.data.items.filter((item) => item.month === '2026-08').every((item) => item.status === 'confirmed')).toBe(true)
  })

  it('明細がある月にはテンプレートを適用しない', () => {
    expect(applyTemplate(sample, 'tpl-normal', '2026-12').ok).toBe(false)
    const applied = applyTemplate(sample, 'tpl-extra', '2026-07')
    expect(applied.ok).toBe(true)
    if (!applied.ok) return
    const created = applied.data.items.filter((item) => item.month === '2026-07')
    expect(created.every((item) => item.status === 'suggested' && item.source === 'template')).toBe(true)
    expect(created.some((item) => item.name === '旅行')).toBe(true)
    expect(applyTemplate(applied.data, 'tpl-normal', '2026-07').ok).toBe(false)
  })

  it('同じ名前の定期候補は足さない', () => {
    const sameMonth = insertRecurring(sample, '2026-12')
    expect(sameMonth.ok).toBe(true)
    if (!sameMonth.ok) return
    expect(sameMonth.added).toBe(0)
    expect(sameMonth.data.items.filter((item) => item.month === '2026-12')).toHaveLength(8)
    const empty = insertRecurring(sample, '2026-06')
    expect(empty.ok).toBe(true)
    if (!empty.ok) return
    expect(empty.added).toBe(8)
    expect(empty.data.items.filter((item) => item.month === '2026-06').every((item) => item.source === 'recurring')).toBe(true)
  })

  it('一括更新は対象月だけを書き換え、過去月の評価を残す', () => {
    const updated = bulkUpdate(sample, [{ id: 'asset-cash', marketValue: 200_000, balance: 200_000 }], '2026-12-08')
    expect(updated.ok).toBe(true)
    if (!updated.ok) return
    const snaps = updated.data.snapshots.filter((snapshot) => snapshot.assetId === 'asset-cash')
    expect(snaps.find((snapshot) => snapshot.month === '2026-09')?.marketValue).toBe(180_000)
    expect(snaps.find((snapshot) => snapshot.month === '2026-12')?.marketValue).toBe(200_000)
    expect(updated.data.assets.find((asset) => asset.id === 'asset-cash')?.marketValue).toBe(200_000)
  })
})
