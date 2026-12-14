import { describe, expect, it } from 'vitest'
import { createDecision } from '../domain/decision.ts'
import { compareHousing } from '../domain/housing.ts'
import { createSampleData } from '../domain/sample.ts'
import { activeParts, cashChangesOf } from '../domain/scenarioParts.ts'
import { deserialize, serialize, STORAGE_KEY, V2_BACKUP_KEY, writeData } from '../domain/storage.ts'
import type { AppData } from '../domain/types.ts'
import { compareWorkTime } from '../domain/workTime.ts'
import { PLAN_SCENARIO_ID } from './plan.ts'
import { approvePart, cancelPart, preparePart, type PartRequest } from './scenarioApproval.ts'
import { scheduledCashChanges } from './scenarioProjection.ts'

const now = new Date(2026, 11, 14)
const outcome = { previousId: null, reason: '', reviewWhen: '' }
const request = (decisionId: string, target: PartRequest['target'] = 'create'): PartRequest => ({
  decisionId, target, mode: 'cash', confirmedBaseline: true,
  period: { start: '2027-02', end: '2027-03', oneTimeMonth: '2027-01', years: 5 },
})
const work = (reduction: string) => createDecision(compareWorkTime({ income: '320000', reduction }, false), { ...outcome, selectedId: 'reduce' })
const home = () => createDecision(compareHousing({ stayMonthly: '100000', lowerMonthly: '80000', lowerOneTime: '160000' }), { ...outcome, selectedId: 'lower' })

function approve(data: AppData, draft: PartRequest): AppData {
  const review = preparePart(data, draft, now)
  if ('reason' in review) throw Error(review.reason)
  const result = approvePart(data, draft, review.token, now)
  if ('error' in result) throw Error(result.error)
  return result.data
}

describe('シナリオ部品の承認と取消', () => {
  it('時短と住まいの部品を独立に保存し、月次計算へ適用して片方だけ外す', () => {
    const savedWork = work('50000')
    const savedHome = home()
    const data = { ...createSampleData(), decisions: [savedHome, savedWork] }
    const original = structuredClone(data)
    const first = approve(data, request(savedWork.id))
    const second = approve(first, request(savedHome.id, 'revision'))
    const parts = cashChangesOf(activeParts(second.appliedParts, PLAN_SCENARIO_ID))
    const scheduled = scheduledCashChanges('2026-12', 4, { income: 320000, living: 190000 }, parts)
    if ('reason' in scheduled) throw Error(scheduled.reason)
    expect([...scheduled.cashChanges]).toEqual([['2027-01', -160000], ['2027-02', -30000], ['2027-03', -30000]])
    const loaded = deserialize(serialize(second))!
    expect(loaded.appliedParts).toEqual(second.appliedParts)
    const cancelled = cancelPart(loaded, loaded.appliedParts[0].id, now)
    if ('error' in cancelled) throw Error(cancelled.error)
    expect(cancelled.data.appliedParts[0].cancelledAt).toBe(now.toISOString())
    expect(cancelled.data.appliedParts[1]).toEqual(first.appliedParts[0])
    expect(cashChangesOf(activeParts(cancelled.data.appliedParts, PLAN_SCENARIO_ID))).toEqual(first.appliedParts[0].changes)
    expect(cancelled.data).toMatchObject({ decisions: original.decisions, assets: original.assets, items: original.items, templates: original.templates })
    expect(cancelled.data.scenarios).toEqual(first.scenarios)
    expect(data).toEqual(original)
  })

  it('同じ判断の再承認と対象期間が重なる別判断を止める', () => {
    const first = work('50000'), second = work('20000')
    const base = approve({ ...createSampleData(), decisions: [first, second] }, request(first.id))
    expect(preparePart(base, request(first.id, 'revision'), now)).toMatchObject({ reason: expect.stringContaining('反映済み') })
    expect(preparePart(base, request(second.id, 'revision'), now)).toMatchObject({ reason: expect.stringContaining('重なります') })
    expect(preparePart(base, {
      ...request(second.id, 'revision'), period: { ...request(second.id).period, start: '2027-04', end: '' },
    }, now)).toHaveProperty('part')
  })

  it('資産または条件が変わった場合は古い承認を拒否する', () => {
    const entry = work('50000')
    const data = { ...createSampleData(), decisions: [entry] }
    const draft = request(entry.id)
    const review = preparePart(data, draft, now)
    if ('reason' in review) throw Error(review.reason)
    const updated = { ...data, assets: data.assets.map((asset, i) => i === 0 ? { ...asset, marketValue: asset.marketValue + 1000 } : asset) }
    expect(approvePart(updated, draft, review.token, now)).toMatchObject({ error: expect.stringContaining('変わりました') })
    expect(approvePart(data, { ...draft, period: { ...draft.period, end: '2027-04' } }, review.token, now)).toHaveProperty('error')
    expect(updated.appliedParts).toEqual([])
  })

  it('金額未確認の案は数値に反映せず、前提メモとして保持できる', () => {
    const entry = work('')
    const data = { ...createSampleData(), decisions: [entry] }
    expect(preparePart(data, request(entry.id), now)).toHaveProperty('reason')
    const applied = approve(data, { ...request(entry.id), mode: 'note' })
    expect(applied.appliedParts[0].changes[0].change).toBeNull()
    expect(applied.appliedParts[0].comparison).toBeNull()
    expect(cashChangesOf(applied.appliedParts)).toEqual([])
    expect(deserialize(serialize(applied))?.appliedParts).toEqual(applied.appliedParts)
  })

  it('主データへの書き込みが失敗した場合は旧シナリオと判断を維持する', () => {
    const entry = work('50000')
    const data = { ...createSampleData(), decisions: [entry] }
    const { appliedParts: _parts, ...legacy } = data
    const v2 = JSON.stringify({ ...legacy, version: 2, lifeEvents: undefined, planSnapshots: undefined, eventExecutions: undefined })
    const backing = new Map([[STORAGE_KEY, v2]])
    const storage = {
      getItem: (key: string) => backing.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (key === STORAGE_KEY) throw Error('容量超過')
        backing.set(key, value)
      },
    }
    expect(() => writeData(storage, v2, approve(data, request(entry.id)))).toThrow('容量超過')
    expect(backing.get(V2_BACKUP_KEY)).toBe(v2)
    expect(backing.get(STORAGE_KEY)).toBe(v2)
    expect(data.appliedParts).toEqual([])
  })
})
