import { describe, expect, it } from 'vitest'
import { createDecision, parseDecisions } from './decision.ts'
import { decisionTheme } from './decisionThemes.ts'
import { compareHousing, HOUSING_ID, validateHousing } from './housing.ts'

describe('住まいの比較', () => {
  it('金額なしで3案を比べ、未確認はゼロに変換しない', () => {
    const comparison = compareHousing({ family: '通院の送迎を頼んでいる' })
    expect(comparison.options.map(({ id }) => id)).toEqual(['stay', 'lower', 'environment'])
    expect(comparison.options[0].axes.money).toBe('毎月 未確認\n引っ越し・初期費用 対象外')
    expect(comparison.options[1].axes.money).toBe('毎月 未確認\n引っ越し・初期費用 未確認')
    expect(comparison.options[2].axes.time).toBe('通勤・移動は未確認')
    expect(comparison.insights[1].answer).toBe('通院の送迎を頼んでいる')
  })

  it('一時費用と毎月の費用を分け、週の移動時間の差を出す', () => {
    const comparison = compareHousing({
      stayMonthly: '100000', stayTravel: '300', lowerMonthly: '80000', lowerOneTime: '160000', lowerTravel: '420',
      environmentOneTime: '0', environmentUnknown: '入居できるか未定',
    })
    expect(comparison.options[1].axes.money).toBe('毎月 80,000円（現状比 −20,000円／月）\n引っ越し・初期費用 160,000円')
    expect(comparison.options[1].axes.time).toBe('週420分（現状比 +120分／週）')
    expect(comparison.options[2].axes.money).toContain('引っ越し・初期費用 0円')
    expect(comparison.conditions.at(-1)?.value).toBe('入居できるか未定')
  })

  it('本人の案を共通記録で保留・選択でき、再検討しても元の記録を保持する', () => {
    const theme = decisionTheme(HOUSING_ID)!
    const original = createDecision(theme.compare({ customTitle: '近所で契約を見直す', customValues: '支援を維持' }, false), {
      previousId: null, selectedId: null, reason: '', reviewWhen: '',
    })
    const next = createDecision(theme.compare({ ...original.comparison.inputs, customTitle: '近所で住み替える' }, false), {
      previousId: original.id, selectedId: 'custom', reason: '支援を維持するため', reviewWhen: '契約更新前',
    })
    expect(parseDecisions([next, original])).toEqual([next, original])
    expect(original.comparison.options.at(-1)?.title).toBe('近所で契約を見直す')
    expect(next.comparison.options.at(-1)?.axes.values).toBe('支援を維持')
    expect(validateHousing({ customMonthly: '100' }, true)).toContain('名前')
    expect(validateHousing({ lowerMonthly: '-1' }, true)).toContain('0以上')
  })
})
