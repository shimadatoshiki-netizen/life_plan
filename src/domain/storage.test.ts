import { describe, expect, it } from 'vitest'
import { createSampleData } from './sample.ts'
import legacy from './fixtures/legacy-v1.json'
import { deserialize, LEGACY_BACKUP_KEY, restoreLegacyData, serialize, STORAGE_KEY, V2_BACKUP_KEY, V3_BACKUP_KEY, writeData } from './storage.ts'

describe('保存', () => {
  it('サンプルは JSON を往復できる', () => {
    const sample = createSampleData()
    expect(deserialize(serialize(sample))).toEqual(sample)
  })

  it('壊れた JSON は読み込まない', () => {
    expect(deserialize('not json')).toBeNull()
    expect(deserialize('{"version":1}')).toBeNull()
    expect(deserialize('{"version":2,"dataset":"real","theme":"light"}')).toBeNull()
  })
})

describe('旧保存データの保護', () => {
  const original = JSON.stringify(legacy, null, 2)

  function storage(raw: string, blockWritesTo?: string) {
    const values = new Map([[STORAGE_KEY, raw]])
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (key === blockWritesTo) throw new Error('保存失敗')
        values.set(key, value)
      },
    }
  }

  it('旧JSONを変換し、旧修正案と収支を保持して原文に戻せる', () => {
    const initial = deserialize(original)!
    expect(initial.version).toBe(7)
    expect(initial.decisions).toEqual([])
    expect(initial.scenarios[0].revision?.living).toBe(190000)
    expect(initial.items[0].amount).toBe(320000)
    const saved = storage(original)
    const current = writeData(saved, original, initial)
    expect(saved.getItem(LEGACY_BACKUP_KEY)).toBe(original)
    expect(deserialize(current)).toEqual(initial)
    const next = writeData(saved, current, { ...initial, theme: 'light' })
    expect(saved.getItem(LEGACY_BACKUP_KEY)).toBe(original)
    restoreLegacyData(saved, next, original)
    expect(saved.getItem(STORAGE_KEY)).toBe(original)
  })

  it('対応外の項目やシナリオを黙って消さない', () => {
    const withParts = { ...legacy, scenarios: [{ ...legacy.scenarios[0], parts: [{ id: 'future-part' }] }] }
    expect(deserialize(JSON.stringify(withParts))).toBeNull()
    expect(deserialize(JSON.stringify({ ...legacy, future: {} }))).toBeNull()
    expect(deserialize(JSON.stringify({ ...legacy, version: 8 }))).toBeNull()
    expect(deserialize(JSON.stringify({ ...legacy, history: [{ id: 'invalid' }] }))).toBeNull()
  })

  it('稼働中のv6に旧JSONを明示的に取り込むときも旧原文を保持する', () => {
    const current = serialize(createSampleData())
    const saved = storage(current)
    writeData(saved, current, deserialize(original)!, original)
    expect(saved.getItem(LEGACY_BACKUP_KEY)).toBe(original)
    expect(deserialize(saved.getItem(STORAGE_KEY)!)?.dataset).toBe('real')
  })

  it('既存のv1退避を残したままv2を退避し、v2原文を復元できる', () => {
    const { appliedParts: _parts, lifeEvents: _events, planSnapshots: _plans, eventExecutions: _execution, ...old } = createSampleData()
    const v2 = JSON.stringify({ ...old, version: 2 })
    const current = deserialize(v2)!
    expect(current.appliedParts).toEqual([])
    const saved = storage(v2)
    saved.setItem(LEGACY_BACKUP_KEY, original)
    const next = writeData(saved, v2, current)
    expect(saved.getItem(LEGACY_BACKUP_KEY)).toBe(original)
    expect(saved.getItem(V2_BACKUP_KEY)).toBe(v2)
    restoreLegacyData(saved, next, v2)
    expect(saved.getItem(STORAGE_KEY)).toBe(v2)
  })

  it('v3の既存修正案を保持し、v1・v2退避を上書きせずv3原文を復元する', () => {
    const initial = deserialize(original)!
    const v3 = JSON.stringify({ ...initial, version: 3, lifeEvents: undefined, planSnapshots: undefined, eventExecutions: undefined })
    const v2 = JSON.stringify({ ...initial, version: 2, appliedParts: undefined, lifeEvents: undefined, planSnapshots: undefined, eventExecutions: undefined })
    const data = deserialize(v3)!
    expect(data.version).toBe(7)
    expect(data.scenarios[0].revision).toEqual(initial.scenarios[0].revision)
    const saved = storage(v3)
    saved.setItem(LEGACY_BACKUP_KEY, original)
    saved.setItem(V2_BACKUP_KEY, v2)
    const current = writeData(saved, v3, data)
    expect(saved.getItem(V3_BACKUP_KEY)).toBe(v3)
    expect(saved.getItem(LEGACY_BACKUP_KEY)).toBe(original)
    expect(saved.getItem(V2_BACKUP_KEY)).toBe(v2)
    restoreLegacyData(saved, current, v3)
    expect(saved.getItem(STORAGE_KEY)).toBe(v3)
  })

  it('退避・書き込みに失敗した場合や旧状態からの更新で、現在の原文を上書きしない', () => {
    const initial = deserialize(original)!
    for (const key of [LEGACY_BACKUP_KEY, STORAGE_KEY]) {
      const saved = storage(original, key)
      expect(() => writeData(saved, original, initial)).toThrow()
      expect(saved.getItem(STORAGE_KEY)).toBe(original)
    }
    const saved = storage(original)
    expect(() => writeData(saved, null, initial)).toThrow('別の画面')
    expect(saved.getItem(STORAGE_KEY)).toBe(original)
  })
})
