import { describe, expect, it } from 'vitest'
import { duplicateTemplate, saveTemplate, setNormalTemplate } from '../domain/actions.ts'
import { cashflowTargets, normalTemplate, type CashflowTarget } from '../domain/cashflowTargets.ts'
import { createDecision } from '../domain/decision.ts'
import { compareHousing } from '../domain/housing.ts'
import { saveLifeEvent, type LifeEventInput, type MonthlyCashflowInput } from '../domain/lifeEvents.ts'
import { createSampleData } from '../domain/sample.ts'
import { editScenario } from '../domain/scenarios.ts'
import { deserialize, restoreLegacyData, serialize, STORAGE_KEY, V5_BACKUP_KEY, writeData } from '../domain/storage.ts'
import type { AppData } from '../domain/types.ts'
import { compareWorkTime } from '../domain/workTime.ts'
import { approveEvent, prepareEvent } from './eventApproval.ts'
import { approvePart, cancelPart, preparePart, type PartRequest } from './scenarioApproval.ts'
import { forecastScenario } from './scenarioComparison.ts'

const now = new Date(2026, 11, 14)
const start = { kind: 'month', value: '2027-02' } as const
const end = { kind: 'month', value: '2027-03' } as const
const open = { kind: 'open' } as const
const sample = createSampleData

function success<T extends { data: AppData }>(result: T | { error: string }): T {
  if ('error' in result) throw Error(result.error)
  return result
}

function action(result: ReturnType<typeof saveTemplate>) {
  if (!result.ok) throw Error(result.error)
  return result.data
}

function fixture(data = sample()) {
  const saved = success(editScenario(data, { kind: 'create', name: '暮らしの案', description: '' }, now))
  const targets = cashflowTargets(saved.data.templates)
  return { ...saved, salary: targets.find(({ itemId }) => itemId === 'ti-normal-salary')!,
    rent: targets.find(({ itemId }) => itemId === 'ti-normal-rent')! }
}

function draft(data: AppData, monthly: MonthlyCashflowInput | undefined, yen = 10000, overrides: Partial<LifeEventInput> = {}) {
  const { data: saved } = success(saveLifeEvent(data, {
    title: '継続予定', details: '', stage: 'planned', amount: { kind: 'confirmed', yen }, timing: start,
    ...(monthly ? { monthly } : {}), ...overrides,
  }, null, now))
  return { data: saved, eventId: saved.lifeEvents[0].id }
}

function approval(data: AppData, scenarioId: string, eventId: string) {
  const request = { eventId, scenarioId }
  const preview = prepareEvent(data, request, now)
  if ('reason' in preview) throw Error(preview.reason)
  return { ...preview, data: success(approveEvent(data, request, preview.token, now)).data }
}

const add = (direction: MonthlyCashflowInput['direction'], ending: MonthlyCashflowInput['end'] = end): MonthlyCashflowInput =>
  ({ direction, operation: 'add', target: null, end: ending })
const replace = ({ templateId, itemId, direction }: CashflowTarget, ending: MonthlyCashflowInput['end'] = end): MonthlyCashflowInput =>
  ({ direction, operation: 'replace', target: { templateId, itemId }, end: ending })

function points(data: AppData, id: string) {
  const forecast = forecastScenario(data, id, 5, now)
  if ('reason' in forecast) throw Error(forecast.reason)
  return forecast.points
}

describe('月次の追加と項目置換', () => {
  it('4種類の月額変更を併用し、開始・終了月を含め、終了時期未定は続ける', () => {
    const { data, id, salary, rent } = fixture()
    const edits = [[add('income', open), 50000], [add('expense'), 10000], [add('expense'), 3000],
      [replace(salary), 270000], [replace(rent), 50000]] as const
    let approved = data
    for (const [monthly, yen] of edits) {
      const event = draft(approved, monthly, yen)
      approved = approval(event.data, id, event.eventId).data
    }
    const before = points(data, id)
    const after = points(approved, id)
    expect(after.slice(0, 5).map((point, i) => [point.month, point.cash - before[i].cash])).toEqual([
      ['2026-12', 0], ['2027-01', 0], ['2027-02', 27000], ['2027-03', 54000], ['2027-04', 104000],
    ])
    expect(approved.appliedParts[0].changes[0]).toMatchObject({ change: -40000,
      itemReplacement: { baseline: 90000, replacement: 50000 } })
    expect(approved).toMatchObject({ assets: data.assets, snapshots: data.snapshots, items: data.items,
      templates: data.templates, decisions: data.decisions, history: data.history })
    expect(deserialize(serialize(approved))).toEqual(approved)
  })

  it('同名項目にはIDで別々に反映し、置換の境界月と0円の競合を確認する', () => {
    const original = sample()
    const template = normalTemplate(original.templates)!
    const namedSame = { ...template.items[0], id: 'same-name-salary', amount: 70000 }
    const { data, id, salary } = fixture(action(saveTemplate(original, { ...template, items: [...template.items, namedSame] })))
    const event = draft(data, replace(salary), salary.amount)
    const first = approval(event.data, id, event.eventId).data
    const conflict = draft(first, replace(salary), 0, { timing: end })
    expect(prepareEvent(conflict.data, { scenarioId: id, eventId: conflict.eventId }, now)).toMatchObject({ reason: expect.stringContaining('重なります') })
    const otherTarget = cashflowTargets(data.templates).find(({ itemId }) => itemId === namedSame.id)!
    const other = draft(first, replace(otherTarget), 0)
    const second = approval(other.data, id, other.eventId).data
    const later = draft(second, replace(salary, open), 0, { timing: { kind: 'month', value: '2027-04' } })
    const result = approval(later.data, id, later.eventId)
    expect(result.data.appliedParts).toHaveLength(3)
    expect(result.part.changes[0].itemReplacement?.replacement).toBe(0)
  })

  it('名称変更を許容し、金額変更・削除・通常月の切替は未試算にする', () => {
    const { data, id, salary } = fixture()
    const event = draft(data, replace(salary), 250000)
    const approved = approval(event.data, id, event.eventId).data
    const template = normalTemplate(approved.templates)!
    const edit = (items: typeof template.items) => action(saveTemplate(approved, { ...template, items }))
    const renamed = edit(template.items.map((item) => item.id === salary.itemId ? { ...item, name: '手取り給与' } : item))
    expect(points(renamed, id)).toEqual(points(approved, id))
    const changed = edit(template.items.map((item) => item.id === salary.itemId ? { ...item, amount: item.amount + 1 } : item))
    expect(forecastScenario(changed, id, 5, now)).toMatchObject({ reason: expect.stringContaining('基準額が変わりました') })
    const deleted = edit(template.items.filter(({ id }) => id !== salary.itemId))
    expect(forecastScenario(deleted, id, 5, now)).not.toHaveProperty('points')
    const duplicated = action(duplicateTemplate(approved, template.id))
    const switched = action(setNormalTemplate(duplicated, duplicated.templates.at(-1)!.id))
    expect(forecastScenario(switched, id, 5, now)).toMatchObject({ reason: expect.stringContaining('置換先') })
    expect(deserialize(serialize(switched))?.appliedParts).toEqual(approved.appliedParts)
  })

  it('金額・年のみ・未確認の終了時期は補完せず、過去の開始月は予測だけに適用する', () => {
    const { data, id, rent } = fixture()
    for (const event of [
      draft(data, add('income', open), 0, { amount: { kind: 'unknown' } }),
      draft(data, add('income', open), 1, { timing: { kind: 'year', value: '2027' } }),
      draft(data, add('expense', { kind: 'year', value: '2027' })),
      draft(data, replace(rent, { kind: 'unknown' })),
    ]) {
      expect(prepareEvent(event.data, { eventId: event.eventId, scenarioId: id }, now)).toHaveProperty('reason')
      expect(deserialize(serialize(event.data))).toEqual(event.data)
    }
    expect(saveLifeEvent(data, { title: '期間', details: '', stage: 'planned', timing: end, amount: { kind: 'unknown' },
      monthly: add('income', start) }, null, now)).toHaveProperty('error')
    const prior = draft(data, add('income'), 10000, { timing: { kind: 'month', value: '2026-10' } })
    const result = approval(prior.data, id, prior.eventId)
    expect(result.part.comparison.month).toBe('2027-01')
    expect(result.data.items).toEqual(data.items)
    expect(result.data.snapshots).toEqual(data.snapshots)
  })

  it('旧判断との競合を双方から検出し、月額追加と一時支出は同時に反映する', () => {
    const { data, id, salary, rent } = fixture()
    const outcome = { previousId: null, reason: '', reviewWhen: '' }
    const work = createDecision(compareWorkTime({ reduction: '50000' }, false), { ...outcome, selectedId: 'reduce' })
    const home = createDecision(compareHousing({ stayMonthly: '90000', lowerMonthly: '80000', lowerOneTime: '100000' }),
      { ...outcome, selectedId: 'lower' })
    let legacy = { ...data, decisions: [work, home] }
    const request = (decisionId: string): PartRequest => ({ decisionId, target: 'revision', scenarioId: id, mode: 'cash',
      confirmedBaseline: true, period: { start: start.value, end: end.value, oneTimeMonth: start.value, years: 5 } })
    for (const decision of [work, home]) {
      const draft = request(decision.id)
      const review = preparePart(legacy, draft, now)
      if ('reason' in review) throw Error(review.reason)
      legacy = success(approvePart(legacy, draft, review.token, now)).data
    }
    for (const target of [salary, rent]) {
      const event = draft(legacy, replace(target))
      expect(prepareEvent(event.data, { eventId: event.eventId, scenarioId: id }, now)).toMatchObject({ reason: expect.stringContaining('重なります') })
    }
    const expense = draft(legacy, add('expense'))
    const recurring = approval(expense.data, id, expense.eventId).data
    const oneTime = draft(recurring, undefined, 20000)
    const combined = approval(oneTime.data, id, oneTime.eventId).data
    expect(combined.appliedParts.slice(2)).toEqual(legacy.appliedParts)
    const fresh = draft({ ...data, decisions: [work] }, replace(salary))
    const approved = approval(fresh.data, id, fresh.eventId).data
    expect(preparePart(approved, request(work.id), now)).toMatchObject({ reason: expect.stringContaining('重なります') })
  })

  it('基準変更後の承認を拒否し、複製先の取消と旧版の失敗・復旧を独立して扱う', () => {
    const { data, id, rent } = fixture()
    const oneTime = draft(data, undefined)
    const v5 = approval(oneTime.data, id, oneTime.eventId).data
    const raw = JSON.stringify({ ...v5, version: 5, planSnapshots: undefined, eventExecutions: undefined }, null, 2)
    expect(deserialize(raw)).toEqual(v5)
    const event = draft(v5, replace(rent))
    const request = { scenarioId: id, eventId: event.eventId }
    const preview = prepareEvent(event.data, request, now)
    if ('reason' in preview) throw Error(preview.reason)
    const template = normalTemplate(event.data.templates)!
    const changed = action(saveTemplate(event.data, { ...template, items: template.items.map((item) =>
      item.id === rent.itemId ? { ...item, amount: item.amount + 100 } : item) }))
    expect(approveEvent(changed, request, preview.token, now)).toHaveProperty('error')
    const approved = success(approveEvent(event.data, request, preview.token, now)).data
    const copy = success(editScenario(approved, { kind: 'copy', id, name: 'コピー', description: '' }, now))
    const part = copy.data.appliedParts.find((item) => item.scenarioId === copy.id && item.eventId === event.eventId)!
    const cancelled = success(cancelPart(copy.data, part.id, now)).data
    expect(cancelled.appliedParts.find((item) => item.id === part.copiedFromPartId)).toEqual(approved.appliedParts[0])
    expect(cancelled.appliedParts.filter((item) => item.cancelledAt)).toEqual([{ ...part, cancelledAt: now.toISOString() }])
    for (const blocked of [V5_BACKUP_KEY, STORAGE_KEY, null]) {
      const local = new Map([[STORAGE_KEY, raw]])
      const storage = { getItem: (key: string) => local.get(key) ?? null, setItem: (key: string, text: string) => {
        if (key === blocked) throw Error('容量不足')
        local.set(key, text)
      } }
      if (blocked) {
        expect(() => writeData(storage, raw, cancelled)).toThrow('容量不足')
        expect(local.get(STORAGE_KEY)).toBe(raw)
      } else {
        const current = writeData(storage, raw, cancelled)
        expect(deserialize(current)).toEqual(cancelled)
        expect(local.get(V5_BACKUP_KEY)).toBe(raw)
        restoreLegacyData(storage, current, raw)
        expect(local.get(STORAGE_KEY)).toBe(raw)
      }
    }
  })
})
