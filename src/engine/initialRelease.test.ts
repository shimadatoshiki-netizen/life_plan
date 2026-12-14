import { describe, expect, it } from 'vitest'
import { totals } from '../domain/aggregate.ts'
import { compareFree } from '../domain/freeDecision.ts'
import { saveLifeEvent } from '../domain/lifeEvents.ts'
import { recordEventExecution } from '../domain/planRecords.ts'
import { createSampleData } from '../domain/sample.ts'
import { createEmptyData } from '../domain/emptyData.ts'
import { effectiveChanges, forecastParts } from '../domain/scenarioParts.ts'
import { editScenario } from '../domain/scenarios.ts'
import { saveStartingPoint, splitStartingAsset } from '../domain/startingPoint.ts'
import { deserialize, restoreLegacyData, serialize, STORAGE_KEY, V6_BACKUP_KEY, writeData } from '../domain/storage.ts'
import type { AppData } from '../domain/types.ts'
import { approveEvent, prepareEvent } from './eventApproval.ts'
import { adoptPlan, reviewAdoption } from './planAdoption.ts'
import { estimateFixedLoan, planningCheck } from './planningChecks.ts'
import { reviewCombination, saveCombination } from './scenarioCombination.ts'

const now = new Date(2026, 11, 14)

function success<T extends { data: AppData } | { error?: string }>(result: T): Extract<T, { data: AppData }> {
  if (!('data' in result)) throw Error(result.error)
  return result as Extract<T, { data: AppData }>
}

function fixture() {
  const { data, id } = success(editScenario(createSampleData(), { kind: 'create', name: '暮らしの案', description: '' }, now))
  const planned = success(saveLifeEvent(data, { title: '旅行', details: '', stage: 'planned',
    amount: { kind: 'confirmed', yen: 200000 }, timing: { kind: 'month', value: '2027-02' } }, null, now)).data
  const eventId = planned.lifeEvents[0].id
  const request = { eventId, scenarioId: id }
  const review = prepareEvent(planned, request, now)
  if ('reason' in review) throw Error(review.reason)
  const approved = success(approveEvent(planned, request, review.token, now)).data
  return { id, eventId, data: approved }
}

describe('初期利用版の保存と比較', () => {
  it('現金を概算で登録し、未入力を保存せず、預金の振り分けで資産合計を増やさない', () => {
    const blank = createEmptyData()
    const estimate = success(saveStartingPoint(blank, { confirmed: false, cash: 200000, income: null, living: 0, investment: null }, now)).data
    expect(estimate.items).toEqual([])
    expect(estimate.templates[0].items.map((item) => item.amount)).toEqual([0])
    const split = success(splitStartingAsset(estimate, estimate.assets[0].id, '預金', 120000, now)).data
    expect(split.assets.map(({ marketValue }) => marketValue)).toEqual([80000, 120000])
    expect(totals(split.assets).assets).toBe(totals(estimate.assets).assets)
    expect(splitStartingAsset(split, split.assets[0].id, '超過', 100000, now)).toHaveProperty('error')
  })

  it('別案で適用月を変更し、採用条件と元の部品を保存する', () => {
    const { id, data } = fixture()
    const original = data.appliedParts[0]
    const edit = { [original.id]: { shift: 3, excluded: false } }
    const review = reviewCombination(data, id, edit, now)
    if ('error' in review) throw Error(review.error)
    const branch = success(saveCombination(data, id, '支出を遅らせる案', edit, review.token, now))
    const shifted = branch.data.appliedParts[0]
    expect(effectiveChanges(shifted)[0].start).toBe('2027-05')
    expect(shifted.approvedAt).toBe(original.approvedAt)
    expect(shifted.changes).toEqual(original.changes)
    const adoption = reviewAdoption(branch.data, branch.id, now)!
    const adopted = success(adoptPlan(branch.data, branch.id, '見直しの余裕を取る', adoption.token, now)).data
    const before = adopted.planSnapshots[0]
    const updated = { ...adopted, templates: adopted.templates.map((template) => ({ ...template, items: template.items.map((entry) =>
      entry.kind === 'income' ? { ...entry, amount: entry.amount + 20000 } : entry) })) }
    const reviewLatest = reviewAdoption(updated, branch.id, now)!
    expect(reviewLatest.candidate.points.at(-1)?.cash).not.toBe(before.points.at(-1)?.cash)
    expect(adoptPlan(updated, branch.id, '', adoption.token, now)).toHaveProperty('error')
    expect(deserialize(serialize(updated))?.planSnapshots[0]).toEqual(before)
  })

  it('実行を確認した場合だけ実績を書き込み、シナリオ間で同じ予定を二重に実行しない', () => {
    const { data, id, eventId } = fixture()
    expect(recordEventExecution(data, { eventId, month: '2027-02', amount: 200000, post: true }, now)).toHaveProperty('error')
    const logged = success(recordEventExecution(data, { eventId, month: '2026-12', amount: 150000, post: true }, now)).data
    expect(logged.items.at(-1)).toMatchObject({ id: logged.eventExecutions[0].itemId, amount: 150000, status: 'confirmed' })
    expect(logged.assets).toEqual(data.assets)
    expect(logged.appliedParts).toEqual(data.appliedParts)
    expect(forecastParts(logged, id)).toEqual([])
    expect(recordEventExecution(logged, { eventId, month: '2026-12', amount: 150000, post: false }, now)).toHaveProperty('error')
    expect(deserialize(serialize(logged))).toEqual(logged)
  })

  it('一時収入は指定月にだけ計上し、資産・実績への書き込みを行わない', () => {
    const { id, data } = fixture()
    const planned = success(saveLifeEvent(data, { title: '臨時収入', details: '', stage: 'planned', onceIncome: true,
      amount: { kind: 'confirmed', yen: 50000 }, timing: { kind: 'month', value: '2027-01' } }, null, now)).data
    const request = { eventId: planned.lifeEvents[0].id, scenarioId: id }
    const review = prepareEvent(planned, request, now)
    if ('reason' in review) throw Error(review.reason)
    expect(review.projection.adjusted.slice(0, 3).map((point, index) =>
      point.cash - review.projection.original[index].cash)).toEqual([0, 50000, 50000])
    const approved = success(approveEvent(planned, request, review.token, now)).data
    expect(approved.items).toEqual(data.items)
    expect(approved.assets).toEqual(data.assets)
    expect(deserialize(serialize(approved))?.lifeEvents[0].kind).toBe('one-time-income')
    const actual = success(recordEventExecution(approved, { eventId: request.eventId, month: '2026-12', amount: 48000, post: true }, now)).data
    expect(actual.items.at(-1)).toMatchObject({ kind: 'income', amount: 48000, status: 'confirmed' })
  })

  it('v6原文を退避し、主保存の失敗を保護する', () => {
    const { data, id } = fixture()
    const raw = JSON.stringify({ ...data, version: 6, planSnapshots: undefined, eventExecutions: undefined }, null, 2)
    const loaded = deserialize(raw)!
    const review = reviewAdoption(loaded, id, now)!
    const adopted = success(adoptPlan(loaded, id, '', review.token, now)).data
    const rows = new Map([[STORAGE_KEY, raw]])
    let fail = true
    const storage = { getItem: (key: string) => rows.get(key) ?? null, setItem: (key: string, value: string) => {
      if (key === STORAGE_KEY && fail) throw Error('容量')
      rows.set(key, value)
    } }
    expect(() => writeData(storage, raw, adopted)).toThrow('容量')
    expect(rows.get(STORAGE_KEY)).toBe(raw)
    expect(rows.get(V6_BACKUP_KEY)).toBe(raw)
    fail = false
    const current = writeData(storage, raw, adopted)
    expect(deserialize(current)?.planSnapshots).toHaveLength(1)
    restoreLegacyData(storage, current, raw)
    expect(rows.get(STORAGE_KEY)).toBe(raw)
  })

  it('自由な案と手動の年金・物価・ローンを根拠がある範囲で処理する', () => {
    const draft = compareFree({ topic: '学び直す', 'alternative-time': '週に半日' }, true)
    expect(draft.options.map(({ id }) => id)).toEqual(['stay', 'alternative', 'trial'])
    expect(draft.options[1].axes).toMatchObject({ time: '週に半日', money: '未確認' })
    const base = createSampleData()
    const result = planningCheck(base, { incomeReduction: 0, inflationPercent: 0, retirementMonth: '2027-02', afterRetirement: 150000 }, now)
    if ('reason' in result) throw Error(result.reason)
    const before = result.original.points[2]
    const after = result.adjusted.points[2]
    expect(before.cash - after.cash).toBe(170000)
    expect(estimateFixedLoan(1200000, 0, 10)).toEqual({ monthly: 10000, total: 1200000 })
  })
})
