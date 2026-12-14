import { describe, expect, it } from 'vitest'
import { totals } from './aggregate.ts'
import { createEmptyData } from './emptyData.ts'
import { emptyDraft, onboardingSummary, parseDraft, parseOnboardingFields } from './onboarding.ts'
import { createSampleData } from './sample.ts'
import { createOnboardedData, splitStartingAsset } from './startingPoint.ts'
import { deserialize, restoreLegacyData, serialize, STORAGE_KEY, V7_BACKUP_KEY, writeData } from './storage.ts'

describe('初回入力と保存', () => {
  const now = new Date(2026, 11, 14)
  const draft = emptyDraft(null)

  it('万円を正確な円に変換し、0円と未知を区別する', () => {
    const result = parseOnboardingFields({ ...draft.fields, cash: '１，２００．１２３４', debt: '0', income: '.5' })
    expect(result).toMatchObject({ cash: 12001234, debt: 0, income: 5000, invested: null, age: null })
    if ('error' in result) throw Error(result.error)
    expect(onboardingSummary(result)).toEqual({ enteredAssets: 12001234, finance: null, difference: null, remaining: null })
    for (const cash of ['-1', '1.23456', '1e3', '1,2', '9007199254740992']) {
      expect(parseOnboardingFields({ ...draft.fields, cash })).toMatchObject({ field: 'cash' })
    }
    expect(parseOnboardingFields({ ...draft.fields, age: '42.5' })).toMatchObject({ field: 'age' })
  })

  it('再開時に入力途中の文字列とステップを戻し、別の初期化セッションの下書きを使わない', () => {
    const pending = { ...draft, session: 'first', step: 1, fields: { ...draft.fields, income: '-' } }
    expect(parseDraft(JSON.stringify(pending), 'first')).toEqual(pending)
    expect(parseDraft(JSON.stringify(pending), 'second')).toEqual(emptyDraft('second'))
    expect(parseDraft('{broken', null)).toEqual(draft)
  })

  it('空欄のまま利用を開始し、任意の年齢・関心だけを独立して保存できる', () => {
    const result = createOnboardedData({ ...draft, step: 3 }, 'light', now)
    if ('error' in result) throw Error(result.error)
    expect(result.data.onboarding).toEqual({ status: 'completed', age: null, interests: [] })
    expect(result.data.assets).toEqual([])
    expect(deserialize(serialize(result.data))).toEqual(result.data)
    const preference = createOnboardedData({ ...draft, step: 3, fields: { ...draft.fields, age: '45' }, interests: ['time'] }, 'dark', now)
    if ('error' in preference) throw Error(preference.error)
    expect(preference.data.onboarding).toEqual({ status: 'completed', age: 45, interests: ['time'] })
    expect(preference.data.items).toEqual([])
    expect(preference.data.scenarios).toEqual([])
  })

  it('概算の評価日と初期資産を保存し、通常月と実績を分け、明細化で合計を保つ', () => {
    const result = createOnboardedData({ ...draft, step: 3,
      fields: { ...draft.fields, cash: '80', invested: '30.2', debt: '20', income: '30', living: '17', investment: '0' },
    }, 'light', now)
    if ('error' in result) throw Error(result.error)
    const { data } = result
    expect(data.assets.map(({ updatedOn, marketValue }) => [updatedOn, marketValue])).toEqual([
      ['2026-12-14', 800000], ['2026-12-14', 302000], ['2026-12-14', 200000],
    ])
    expect(data.items).toEqual([])
    expect(data.templates[0].items.map(({ amount }) => amount)).toEqual([300000, 170000, 0])
    for (const asset of data.assets) {
      const split = splitStartingAsset(data, asset.id, '匿名の内訳', 10000, now)
      if ('error' in split) throw Error(split.error)
      expect(totals(split.data.assets).net).toBe(totals(data.assets).net)
      expect(split.data.assets.at(-1)?.marketValue).toBe(10000)
    }
    expect(deserialize(serialize(data))).toEqual(data)
  })

  it('v7の既存データをオンボーディングなしで読み、v8保存前に原文を退避する', () => {
    const raw = JSON.stringify({ ...createSampleData(), version: 7 }, null, 2)
    const legacy = deserialize(raw)!
    expect(legacy.onboarding).toBeUndefined()
    expect(legacy.assets).toEqual(createSampleData().assets)
    const values = new Map([[STORAGE_KEY, raw]])
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => {
      if (key === STORAGE_KEY && value !== raw && !values.has('allow')) throw new Error('容量不足')
      values.set(key, value)
    } }
    expect(() => writeData(storage, raw, legacy)).toThrow('容量不足')
    expect(values.get(STORAGE_KEY)).toBe(raw)
    expect(values.get(V7_BACKUP_KEY)).toBe(raw)
    values.set('allow', '')
    const current = writeData(storage, raw, legacy)
    restoreLegacyData(storage, current, raw)
    expect(values.get(STORAGE_KEY)).toBe(raw)
  })

  it('既存資産のある保存データを初期設定途中として開かない', () => {
    const pending = { status: 'pending', id: 'new-start' } as const
    expect(deserialize(JSON.stringify({ ...createEmptyData(), onboarding: pending }))?.onboarding).toEqual(pending)
    expect(deserialize(JSON.stringify({ ...createSampleData(), dataset: 'real', onboarding: pending }))).toBeNull()
  })
})
