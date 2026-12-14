import { describe, expect, it } from 'vitest'
import { createDecision } from './decision.ts'
import { createSampleData } from './sample.ts'
import { availableScenarios, BASE_SCENARIO, editScenario, type ScenarioEdit } from './scenarios.ts'
import { deserialize, serialize, STORAGE_KEY, V3_BACKUP_KEY, writeData } from './storage.ts'
import type { AppData } from './types.ts'
import { compareWorkTime } from './workTime.ts'
import { approvePart, cancelPart, preparePart, type PartRequest } from '../engine/scenarioApproval.ts'
import { forecastScenario } from '../engine/scenarioComparison.ts'

const now = new Date(2026, 11, 14)
const decision = createDecision(compareWorkTime({ reduction: '50000' }, false), {
  selectedId: 'reduce', previousId: null, reason: '', reviewWhen: '',
})
const period = { start: '2027-01', end: '2027-02', oneTimeMonth: '2027-01', years: 5 } as const
const request = (scenarioId: string): PartRequest => ({
  decisionId: decision.id, target: 'revision', scenarioId, mode: 'cash', confirmedBaseline: true, period,
})
function edit(data: AppData, change: ScenarioEdit) {
  const result = editScenario(data, change, now)
  if ('error' in result) throw Error(result.error)
  return result
}
function approve(data: AppData, scenarioId: string) {
  const draft = request(scenarioId)
  const review = preparePart(data, draft, now)
  if ('reason' in review) throw Error(review.reason)
  const result = approvePart(data, draft, review.token, now)
  if ('error' in result) throw Error(result.error)
  return result.data
}

describe('独立したシナリオ', () => {
  it('同じ判断を2件のシナリオに適用し、シナリオ内だけ重複を拒否する', () => {
    const data = { ...createSampleData(), decisions: [decision] }
    const a = edit(data, { kind: 'create', name: 'A', description: '' })
    const b = edit(a.data, { kind: 'create', name: 'B', description: '別案' })
    const first = approve(b.data, a.id)
    const second = approve(first, b.id)
    expect(second.appliedParts.map(({ scenarioId }) => scenarioId)).toEqual([b.id, a.id])
    expect(preparePart(second, request(a.id), now)).toHaveProperty('reason')
    expect(second).toMatchObject({ assets: data.assets, items: data.items, templates: data.templates, decisions: data.decisions })
  })

  it('複製は別のIDを持ち、承認を付け直さず一方だけ取消できる', () => {
    const base = edit({ ...createSampleData(), decisions: [decision] }, { kind: 'create', name: '元案', description: '' })
    const withPart = approve(base.data, base.id)
    const clone = edit(withPart, { kind: 'copy', id: base.id, name: '別の案', description: '' })
    const [copy, original] = clone.data.appliedParts
    expect(clone.id).not.toBe(base.id)
    expect(copy.id).not.toBe(original.id)
    expect(copy.copiedFromPartId).toBe(original.id)
    expect(copy.approvedAt).toBe(original.approvedAt)
    expect(clone.data.scenarios[1].copiedFromId).toBe(base.id)
    const loaded = deserialize(serialize(clone.data))!
    const cancelled = cancelPart(loaded, copy.id, now)
    if ('error' in cancelled) throw Error(cancelled.error)
    expect(cancelled.data.appliedParts[0].cancelledAt).not.toBeNull()
    expect(cancelled.data.appliedParts[1]).toEqual(original)
  })

  it('共通の起点・期間で計算し、承認済み部品の有無による差を出す', () => {
    const base = edit({ ...createSampleData(), decisions: [decision] }, { kind: 'create', name: '時短', description: '' })
    const data = approve(base.data, base.id)
    const before = forecastScenario(data, BASE_SCENARIO, 5, now)
    const after = forecastScenario(data, base.id, 5, now)
    if (!('points' in before) || !('points' in after) || !before.points || !after.points) throw Error('試算に失敗しました。')
    expect(before.reference.month).toBe(after.reference.month)
    expect(before.points.map(({ month }) => month)).toEqual(after.points.map(({ month }) => month))
    expect(before.points[0]).toEqual(after.points[0])
    expect(after.points.at(-1)!.cash - before.points.at(-1)!.cash).toBe(-100000)
  })

  it('一覧から外しても判断・部品を残し、確認済みの承認を拒否する', () => {
    const base = edit({ ...createSampleData(), decisions: [decision] }, { kind: 'create', name: '時短', description: '' })
    const review = preparePart(base.data, request(base.id), now)
    if ('reason' in review) throw Error(review.reason)
    const withPart = approve(base.data, base.id)
    const archived = edit(withPart, { kind: 'archive', id: base.id }).data
    expect(availableScenarios(archived)).toHaveLength(0)
    expect(archived.appliedParts).toEqual(withPart.appliedParts)
    expect(archived.decisions).toEqual(withPart.decisions)
    expect(approvePart(archived, request(base.id), review.token, now)).toHaveProperty('error')
    expect(availableScenarios(edit(archived, { kind: 'restore', id: base.id }).data)).toHaveLength(1)
  })

  it('複製中の保存失敗でも旧JSONへ中途半端な部品を書かない', () => {
    const base = edit({ ...createSampleData(), decisions: [decision] }, { kind: 'create', name: '時短', description: '' })
    const approved = approve(base.data, base.id)
    const v3 = JSON.stringify({ ...approved, version: 3, lifeEvents: undefined, planSnapshots: undefined, eventExecutions: undefined })
    const backing = new Map([[STORAGE_KEY, v3]])
    const storage = {
      getItem: (key: string) => backing.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (key === STORAGE_KEY) throw Error('容量超過')
        backing.set(key, value)
      },
    }
    const copy = edit(approved, { kind: 'copy', id: base.id, name: 'コピー', description: '' })
    expect(() => writeData(storage, v3, copy.data)).toThrow('容量超過')
    expect(backing.get(V3_BACKUP_KEY)).toBe(v3)
    expect(backing.get(STORAGE_KEY)).toBe(v3)
  })
})
