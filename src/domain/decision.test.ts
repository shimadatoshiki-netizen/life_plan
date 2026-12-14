import { describe, expect, it } from 'vitest'
import { createDecision, parseDecisions } from './decision.ts'
import { compareWorkTime, normalMonthInputs, validateWorkTime } from './workTime.ts'
import { createSampleData } from './sample.ts'
import { deserialize, serialize } from './storage.ts'

describe('人生の比較・意思決定', () => {
  it('金額なしで比較して保留し、提案を決定にしない', () => {
    const base = compareWorkTime({ hope: '学ぶ時間がほしい' }, false)
    expect(base.options.map(({ id }) => id)).toEqual(['stay', 'reduce'])
    expect(base.options[0].axes.money).toBe('月の現金収支は算出不可')
    const suggested = compareWorkTime(base.inputs, true)
    expect(suggested.options.map(({ id }) => id)).toEqual(['stay', 'reduce', 'trial'])
    const entry = createDecision(suggested, { selectedId: null, previousId: null, reason: '', reviewWhen: '' })
    expect(entry.selectedId).toBeNull()
    expect(parseDecisions([entry])).toEqual([entry])
  })

  it('通常月のサンプルを任意で参照し、月と週の差を示す', () => {
    const sample = createSampleData()
    const inputs = normalMonthInputs(sample.templates.find(({ kind }) => kind === 'normal')!)
    const comparison = compareWorkTime({ ...inputs, reduction: '50000', hours: '40', newHours: '32' }, false)
    expect(comparison.options[0].axes.money).toContain('+30,000円')
    expect(comparison.options[1].axes.money).toContain('−20,000円')
    expect(comparison.options[1].axes.time).toContain('週8時間減る')
    expect(validateWorkTime({ hours: '40', newHours: '41' })).toBeTruthy()
    expect(validateWorkTime({ income: '100', reduction: '101' })).toBeTruthy()
    expect(validateWorkTime({ hours: '0' })).toBeNull()
  })

  it('入力や再検討を変えても採用時の条件と結果を保持する', () => {
    const data = createSampleData()
    const comparison = compareWorkTime({ income: '320000', living: '190000', investment: '100000' }, false)
    const original = createDecision(comparison, { selectedId: 'stay', previousId: null, reason: '準備する', reviewWhen: '学期末' })
    comparison.inputs.income = '0'
    comparison.options[0].axes.money = '変更'
    const review = createDecision(comparison, { selectedId: null, previousId: original.id, reason: '', reviewWhen: '' })
    const restored = deserialize(serialize({ ...data, templates: [], decisions: [review, original] }))
    expect(restored?.decisions[1].comparison.inputs.income).toBe('320000')
    expect(restored?.decisions[1].comparison.options[0].axes.money).toContain('+30,000円')
    expect(parseDecisions([review])).toBeNull()
  })
})
