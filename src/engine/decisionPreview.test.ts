import { describe, expect, it } from 'vitest'
import { createDecision } from '../domain/decision.ts'
import { decisionImpact, decisionPreviewPath } from '../domain/decisionImpact.ts'
import { compareHousing } from '../domain/housing.ts'
import { createSampleData } from '../domain/sample.ts'
import { createEmptyData } from '../domain/emptyData.ts'
import { compareWorkTime } from '../domain/workTime.ts'
import { projectDecision, scenarioReference } from './decisionPreview.ts'

const now = new Date(2026, 11, 14)
const period = { start: '2027-02', end: '2027-03', oneTimeMonth: '2027-01', years: 5 } as const
const work = (inputs: Record<string, string>, selectedId: string | null = 'reduce') => createDecision(
  compareWorkTime(inputs, true), { selectedId, previousId: null, reason: '', reviewWhen: '' },
)
const home = (inputs: Record<string, string>) => createDecision(
  compareHousing(inputs), { selectedId: 'lower', previousId: null, reason: '', reviewWhen: '' },
)

describe('判断からシナリオへのプレビュー', () => {
  it('開始・終了月の間だけ減収を適用し、判断の出所を保持する', () => {
    const data = createSampleData()
    const entry = work({ income: '310000', reduction: '50000', hours: '40', newHours: '32' })
    const impact = decisionImpact(entry)!
    const reference = scenarioReference(data, 'base', now)
    expect(reference.income).toBe(320000)
    expect(impact.recordedIncome).toBe(310000)
    expect(impact.time).toMatchObject({ before: 40, after: 32 })
    expect(impact.flows[0].source).toEqual({ decisionId: entry.id, optionId: 'reduce', fields: ['reduction'] })
    const result = projectDecision(data, reference, impact, period, true)
    if ('reason' in result) throw new Error(result.reason)
    const deltas = result.adjusted.slice(0, 5).map((point, i) => point.cash - result.original[i].cash)
    expect(deltas).toEqual([0, 0, -50000, -100000, -100000])
    expect(result.adjusted[4].invested).toBe(result.original[4].invested)
  })

  it('住まいの一時費用を別の発生月に1回適用し、継続費用を期間内に変更する', () => {
    const data = createSampleData()
    const impact = decisionImpact(home({ stayMonthly: '100000', lowerMonthly: '80000', lowerOneTime: '160000' }))!
    const result = projectDecision(data, scenarioReference(data, 'base', now), impact, period, true)
    if ('reason' in result) throw new Error(result.reason)
    expect(result.adjusted.slice(0, 5).map((point, i) => point.net - result.original[i].net))
      .toEqual([0, -160000, -140000, -120000, -120000])
  })

  it('未入力、明示的な0、保留・未定の試行案を区別する', () => {
    const data = createSampleData()
    const ref = scenarioReference(data, 'base', now)
    expect(projectDecision(data, ref, decisionImpact(work({}))!, period, true)).toHaveProperty('reason')
    expect(projectDecision(data, ref, decisionImpact(work({ reduction: '0' }))!, period, false)).toHaveProperty('adjusted')
    expect(projectDecision(data, ref,
      decisionImpact(home({ stayMonthly: '0', lowerMonthly: '0', lowerOneTime: '0' }))!, period, false)).toHaveProperty('adjusted')
    expect(projectDecision(data, ref,
      decisionImpact(home({ stayMonthly: '0', lowerMonthly: '0' }))!, period, true)).toHaveProperty('reason')
    expect(decisionPreviewPath(work({}, null))).toBeNull()
    expect(decisionImpact(work({ reduction: '50000' }, 'trial'))?.flows[0].change).toBeNull()
    expect(decisionImpact(work({}, 'stay'))?.flows).toEqual([])
  })

  it('現在データが足りないときや適用期間が無効なときは推移を出さない', () => {
    const empty = createEmptyData()
    const impact = decisionImpact(work({ reduction: '10000' }))!
    expect(projectDecision(empty, scenarioReference(empty, 'base', now), impact, period, true)).toHaveProperty('reason')
    const data = createSampleData()
    const ref = scenarioReference(data, 'base', now)
    expect(projectDecision(data, ref, impact, period, false)).toHaveProperty('reason')
    expect(projectDecision(data, ref, impact, { ...period, end: '2027-01' }, true)).toHaveProperty('reason')
    expect(projectDecision(data, ref, decisionImpact(home({ stayMonthly: '1', lowerMonthly: '1', lowerOneTime: '1' }))!,
      { ...period, oneTimeMonth: '2026-12' }, true)).toHaveProperty('reason')
  })

  it('保存済み修正案と最新資産を読んでも、元の決定と既存データを変更しない', () => {
    const data = createSampleData()
    const entry = work({ income: '300000', reduction: '20000' })
    data.decisions = [entry]
    data.scenarios = [{
      id: 'plan-current', name: '匿名修正案', original: null, latest: null, parts: [],
      revision: { savedOn: '2026-12-14', reason: '', assumptions: { expectedReturnBps: 50, inflationBps: 0 }, living: 170000, investment: 90000 },
    }]
    const frozen = structuredClone(data)
    const ref = scenarioReference(data, 'revision', now)
    expect(ref).toMatchObject({ income: 320000, living: 170000, investment: 90000, expectedReturnBps: 50 })
    const refAfter = scenarioReference({ ...data, assets: data.assets.filter(({ category }) => category !== 'cash') }, 'revision', now)
    expect(refAfter.cash).not.toEqual(ref.cash)
    expect(projectDecision(data, ref, decisionImpact(entry)!, period, true)).toHaveProperty('original')
    expect(data).toEqual(frozen)
  })
})
