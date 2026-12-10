import { describe, expect, it } from 'vitest'
import {
  applyTemplate,
  bulkUpdate,
  confirmMonth,
  copyKind,
  duplicateAsset,
  copyMonth,
  savePlanRevision,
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
    expect(created).toHaveLength(9)
    expect(created.every((item) => item.status === 'suggested' && item.source === 'copied')).toBe(true)
    expect(created.find((item) => item.name === 'スマホ')?.group).toBe('通信費')
    expect(copied.data.items.filter((item) => item.month === '2026-12').every((item) => item.status === 'confirmed')).toBe(true)
    expect(copyMonth(copied.data, '2026-12', '2026-08').ok).toBe(false)
    const confirmed = confirmMonth(copied.data, '2026-08')
    expect(confirmed.ok).toBe(true)
    if (!confirmed.ok) return
    expect(confirmed.data.items.filter((item) => item.month === '2026-08').every((item) => item.status === 'confirmed')).toBe(true)
  })

  it('区分だけのコピーは、その区分が無い月へ候補として入れる', () => {
    expect(copyKind(sample, '2026-12', '2026-12', 'fixed').ok).toBe(false)
    const fixed = copyKind(sample, '2026-12', '2026-08', 'fixed')
    expect(fixed.ok).toBe(true)
    if (!fixed.ok) return
    const created = fixed.data.items.filter((item) => item.month === '2026-08')
    expect(created.map((item) => item.name)).toEqual(['住居費', 'スマホ', '自宅のネット', '保険料'])
    expect(created.every((item) => item.kind === 'fixed' && item.status === 'suggested' && item.source === 'copied')).toBe(true)
    expect(created.find((item) => item.name === 'スマホ')?.group).toBe('通信費')
    expect(fixed.data.items.filter((item) => item.month === '2026-12' && item.kind === 'fixed').every((item) => item.status === 'confirmed')).toBe(true)
    expect(copyKind(fixed.data, '2026-12', '2026-08', 'fixed').ok).toBe(false)
    const variable = copyKind(fixed.data, '2026-12', '2026-08', 'variable')
    expect(variable.ok).toBe(true)
    if (!variable.ok) return
    const added = variable.data.items.filter((item) => item.month === '2026-08' && item.kind === 'variable')
    expect(added.map((item) => item.name)).toEqual(['食費', '日用品'])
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
    expect(sameMonth.data.items.filter((item) => item.month === '2026-12')).toHaveLength(9)
    const empty = insertRecurring(sample, '2026-06')
    expect(empty.ok).toBe(true)
    if (!empty.ok) return
    expect(empty.added).toBe(9)
    expect(empty.data.items.filter((item) => item.month === '2026-06').every((item) => item.source === 'recurring')).toBe(true)
  })

  it('資産のコピーは新しい名前で足し、過去月の推移は写さない', () => {
    const copied = duplicateAsset(sample, 'asset-nisa')
    expect(copied.ok).toBe(true)
    if (!copied.ok) return
    const copy = copied.data.assets.find((asset) => asset.name === '全世界株式のコピー')
    expect(copy?.marketValue).toBe(1_800_000)
    expect(copy?.id).not.toBe('asset-nisa')
    expect(copied.data.assets.filter((asset) => asset.id === 'asset-nisa')).toHaveLength(1)
    const copySnaps = copied.data.snapshots.filter((snapshot) => snapshot.assetId === copy?.id)
    expect(copySnaps).toHaveLength(1)
    expect(copySnaps[0]?.month).toBe('2026-12')
    expect(copied.data.snapshots.filter((snapshot) => snapshot.assetId === 'asset-nisa' && snapshot.month === '2026-09')).toHaveLength(1)
    const again = duplicateAsset(copied.data, 'asset-nisa')
    expect(again.ok).toBe(true)
    if (!again.ok) return
    expect(again.data.assets.some((asset) => asset.name === '全世界株式のコピー2')).toBe(true)
    expect(duplicateAsset(sample, 'missing').ok).toBe(false)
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

  it('修正案の生活費を下げても明細と通常月は残る', () => {
    const saved = savePlanRevision(sample, { living: 180_000, investment: 100_000, expectedReturnBps: 0 })
    expect(saved.ok).toBe(true)
    if (!saved.ok) return
    expect(saved.data.items).toEqual(sample.items)
    expect(saved.data.templates).toEqual(sample.templates)
    expect(saved.data.scenarios[0]?.revision?.living).toBe(180_000)
    expect(saved.data.scenarios[0]?.original).toBeNull()
  })
})
