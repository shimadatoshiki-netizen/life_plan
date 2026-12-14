import { describe, expect, it } from 'vitest'
import { createDecision } from '../domain/decision.ts'
import { compareHousing } from '../domain/housing.ts'
import { cancelLifeEvent, saveLifeEvent, type LifeEventInput } from '../domain/lifeEvents.ts'
import { createSampleData } from '../domain/sample.ts'
import { activeParts, cashChangesOf } from '../domain/scenarioParts.ts'
import { editScenario, type ScenarioEdit } from '../domain/scenarios.ts'
import { deserialize, restoreLegacyData, serialize, STORAGE_KEY, V4_BACKUP_KEY, writeData } from '../domain/storage.ts'
import type { AppData } from '../domain/types.ts'
import { approveEvent, prepareEvent } from './eventApproval.ts'
import { approvePart, cancelPart, preparePart, type PartRequest } from './scenarioApproval.ts'
import { scheduledCashChanges } from './scenarioProjection.ts'

const now = new Date(2026, 11, 14)
const input: LifeEventInput = {
  title: '旅行', details: '宿泊費と交通費', stage: 'planned',
  amount: { kind: 'estimate', yen: 60000 }, timing: { kind: 'month', value: '2027-02' },
}
function saved<T extends { data: AppData }>(result: T | { error: string }): T {
  if ('error' in result) throw Error(result.error)
  return result
}
function scenario(data = createSampleData(), edit: ScenarioEdit = { kind: 'create', name: '検討案', description: '' }) {
  return saved(editScenario(data, edit, now))
}
function planned(data: AppData, patch: Partial<LifeEventInput> = {}, previousId: string | null = null) {
  const next = saved(saveLifeEvent(data, { ...input, ...patch }, previousId, now)).data
  return { data: next, eventId: next.lifeEvents[0].id }
}
function review(data: AppData, scenarioId: string, eventId: string) {
  const request = { scenarioId, eventId }
  const preview = prepareEvent(data, request, now)
  if ('reason' in preview) throw Error(preview.reason)
  return { ...preview, request }
}
function withHousing(data: AppData, scenarioId: string) {
  const decision = createDecision(compareHousing({ stayMonthly: '100000', lowerMonthly: '80000', lowerOneTime: '160000' }),
    { selectedId: 'lower', previousId: null, reason: '', reviewWhen: '' })
  const base = { ...data, decisions: [decision] }
  const request: PartRequest = { decisionId: decision.id, target: 'revision', scenarioId, mode: 'cash',
    confirmedBaseline: true, period: { start: '2027-03', end: '2027-04', oneTimeMonth: '2027-02', years: 5 } }
  const preview = preparePart(base, request, now)
  if ('reason' in preview) throw Error(preview.reason)
  return saved(approvePart(base, request, preview.token, now)).data
}

describe('一時支出イベント', () => {
  it('意思決定と別イベントが同じ月に併存し、単発支出と継続収支を区別する', () => {
    const target = scenario()
    const base = withHousing(target.data, target.id)
    const trip = planned(base)
    const preview = review(trip.data, target.id, trip.eventId)
    expect(preview.projection.adjusted.slice(0, 4).map((point, index) =>
      [point.month, point.cash - preview.projection.original[index].cash])).toEqual([
      ['2026-12', 0], ['2027-01', 0], ['2027-02', -60000], ['2027-03', -60000],
    ])
    expect(trip.data.appliedParts).toEqual(base.appliedParts)
    const approved = saved(approveEvent(trip.data, preview.request, preview.token, now)).data
    const other = planned(approved, { title: '家具', amount: { kind: 'confirmed', yen: 10000 } })
    const second = review(other.data, target.id, other.eventId)
    const result = saved(approveEvent(other.data, second.request, second.token, now)).data
    const changes = cashChangesOf(activeParts(result.appliedParts, target.id))
    const projected = scheduledCashChanges('2026-12', 5, { living: 190000, income: 320000 }, changes)
    expect(projected).toEqual({ cashChanges: new Map([['2027-02', -230000], ['2027-03', 20000], ['2027-04', 20000]]) })
    expect(result).toMatchObject({ assets: base.assets, snapshots: base.snapshots, items: base.items, recurring: base.recurring,
      templates: base.templates, decisions: base.decisions, history: base.history })
    expect(result.appliedParts.at(-1)).toEqual(base.appliedParts[0])
    expect(deserialize(serialize(result))).toEqual(result)
  })

  it('未入力、年のみ、検討中と明示的な0円を区別する', () => {
    const target = scenario()
    const zero = { kind: 'confirmed', yen: 0 } as const
    const unknown = planned(target.data, { amount: { kind: 'unknown' } })
    const year = planned(unknown.data, { amount: zero, timing: { kind: 'year', value: '2027' } })
    const considering = planned(year.data, { amount: zero, stage: 'considering' })
    for (const { data, eventId } of [unknown, year, considering]) {
      expect(prepareEvent(data, { scenarioId: target.id, eventId }, now)).toHaveProperty('reason')
      expect(deserialize(serialize(data))).toEqual(data)
    }
    const event = planned(considering.data, { amount: zero })
    const { part, request, token } = review(event.data, target.id, event.eventId)
    expect(part.changes[0].change).toBe(0)
    expect(part.comparison.cashAfter).toBe(part.comparison.cashBefore)
    const approved = saved(approveEvent(event.data, request, token, now)).data
    expect(deserialize(serialize(approved))).toEqual(approved)
  })

  it('版を保存し、複製元の承認日時と別シナリオを保って対象の部品だけ取り消す', () => {
    const target = scenario()
    const event = planned(target.data)
    const preview = review(event.data, target.id, event.eventId)
    const approved = saved(approveEvent(event.data, preview.request, preview.token, now)).data
    const copy = scenario(approved, { kind: 'copy', id: target.id, name: '別案', description: '' })
    const [copied, original] = copy.data.appliedParts
    expect(copied).toMatchObject({ scenarioId: copy.id, copiedFromPartId: original.id, approvedAt: original.approvedAt, eventId: event.eventId })
    expect(copied.id).not.toBe(original.id)
    expect(prepareEvent(copy.data, preview.request, now)).toHaveProperty('reason')
    const revised = planned(copy.data, { timing: { kind: 'month', value: '2027-03' } }, event.eventId)
    expect(prepareEvent(revised.data, { scenarioId: target.id, eventId: revised.eventId }, now)).toHaveProperty('reason')
    const cancelled = saved(cancelPart(revised.data, original.id, now)).data
    expect(cancelLifeEvent(cancelled, event.eventId, now)).toHaveProperty('error')
    const next = review(cancelled, target.id, revised.eventId)
    const updated = saved(approveEvent(cancelled, next.request, next.token, now)).data
    expect(updated.appliedParts[1]).toEqual(copied)
    expect(updated.appliedParts[2]).toEqual({ ...original, cancelledAt: now.toISOString() })
    expect(updated.lifeEvents[1]).toEqual(event.data.lifeEvents[0])
    expect(deserialize(serialize(updated))).toEqual(updated)
  })

  it('基準や対象イベントの版が変わると古い承認を拒否する', () => {
    const target = scenario()
    const event = planned(target.data)
    const preview = review(event.data, target.id, event.eventId)
    const changed = { ...event.data, assets: event.data.assets.map((asset, index) =>
      index === 0 ? { ...asset, marketValue: asset.marketValue + 1, balance: asset.balance + 1 } : asset) }
    expect(approveEvent(changed, preview.request, preview.token, now)).toHaveProperty('error')
    const revised = planned(event.data, { title: '変更版' }, event.eventId)
    expect(approveEvent(revised.data, preview.request, preview.token, now)).toHaveProperty('error')
    expect(changed.appliedParts).toEqual([])
  })

  it('予測の起点が適用月を過ぎていても、支出を再計上せず承認記録を保持する', () => {
    const target = scenario()
    const event = planned(target.data)
    const { token, request } = review(event.data, target.id, event.eventId)
    const approved = saved(approveEvent(event.data, request, token, now)).data
    const changes = cashChangesOf(activeParts(approved.appliedParts, target.id))
    const result = scheduledCashChanges('2027-03', 12, { living: 190000, income: 320000 }, changes)
    expect(result).toEqual({ cashChanges: new Map() })
    expect(approved.appliedParts[0].comparison?.month).toBe('2027-02')
    expect(approved.lifeEvents[0].stage).toBe('planned')
    expect(approved.items).toEqual(target.data.items)
    expect(approved.snapshots).toEqual(target.data.snapshots)
  })

  it('v4の判断部品をそのまま保持し、主書き込みや退避の失敗を保護して原文を復元する', () => {
    const target = scenario()
    const v4 = withHousing(target.data, target.id)
    const raw = JSON.stringify({ ...v4, version: 4, lifeEvents: undefined, planSnapshots: undefined, eventExecutions: undefined }, null, 2)
    const migrated = deserialize(raw)!
    expect(migrated).toEqual(v4)
    const event = planned(migrated)
    const { request, token } = review(event.data, target.id, event.eventId)
    const { data: next } = saved(approveEvent(event.data, request, token, now))
    for (const blocked of [STORAGE_KEY, V4_BACKUP_KEY, null]) {
      const values = new Map([[STORAGE_KEY, raw]])
      const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => {
        if (key === blocked) throw Error('保存できません')
        values.set(key, value)
      } }
      if (blocked) {
        expect(() => writeData(storage, raw, next)).toThrow()
        expect(values.get(STORAGE_KEY)).toBe(raw)
      } else {
        const current = writeData(storage, raw, next)
        expect(values.get(V4_BACKUP_KEY)).toBe(raw)
        expect(deserialize(current)?.appliedParts[1]).toEqual(v4.appliedParts[0])
        restoreLegacyData(storage, current, raw)
        expect(values.get(STORAGE_KEY)).toBe(raw)
      }
    }
  })
})
