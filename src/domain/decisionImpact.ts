import type { DecisionOption, DecisionRecord } from './decision.ts'
import { FREE_THEME_ID } from './freeDecision.ts'
import { HOUSING_ID } from './housing.ts'
import { isYen, parseYen } from './money.ts'
import { WORK_TIME_ID } from './workTime.ts'

interface InputSource {
  decisionId: string
  optionId: string
  fields: string[]
}

export interface ImpactFlow {
  label: string
  frequency: 'once' | 'monthly'
  direction: 'income' | 'expense'
  // Signed change in the named category. null means the change is unknown.
  change: number | null
  source: InputSource
}

export interface DecisionImpact {
  option: DecisionOption
  flows: ImpactFlow[]
  time: { before: number | null; after: number | null; unit: string; source: InputSource } | null
  recordedIncome: number | null
  recordedHousingCost: number | null
  dependencies: readonly { question: string; answer: string }[]
  unresolvedCondition: string
}

export function decisionPreviewPath(decision: DecisionRecord): string | null {
  return decisionImpact(decision) ? `#/scenario?preview=${encodeURIComponent(decision.id)}` : null
}

export function decisionImpact(decision: DecisionRecord): DecisionImpact | null {
  const { comparison, selectedId } = decision
  const option = comparison.options.find(({ id }) => id === selectedId)
  if (!option) return null
  if (comparison.themeId === FREE_THEME_ID) return { option, flows: [], time: null, recordedIncome: null, recordedHousingCost: null,
    dependencies: comparison.insights, unresolvedCondition: '自由テーマの案は定性的な前提として記録します。' }
  if (comparison.themeId !== WORK_TIME_ID && comparison.themeId !== HOUSING_ID) return null

  const money = (key: string) => parseYen(comparison.inputs[key] ?? '')
  const source = (...fields: string[]): InputSource => ({ decisionId: decision.id, optionId: option.id, fields })
  const makeFlow = (
    label: string, frequency: ImpactFlow['frequency'], direction: ImpactFlow['direction'], change: number | null, ...fields: string[]
  ): ImpactFlow => ({ label, frequency, direction, change, source: source(...fields) })

  if (comparison.themeId === WORK_TIME_ID) {
    if (option.id !== 'stay' && option.id !== 'reduce' && option.id !== 'trial') return null
    const reduction = option.id === 'reduce' ? money('reduction') : null
    const before = weeklyTime(comparison.inputs.hours, 168)
    const after = option.id === 'reduce' ? weeklyTime(comparison.inputs.newHours, 168) : before
    return {
      option,
      flows: option.id === 'stay' ? [] : [
        makeFlow('手取りの変更', 'monthly', 'income', reduction === null ? null : -reduction, ...(option.id === 'trial' ? [] : ['reduction'])),
      ],
      time: option.id === 'trial' ? null : {
        before, after, unit: '時間／週', source: option.id === 'stay' ? source('hours') : source('hours', 'newHours'),
      },
      recordedIncome: money('income'),
      recordedHousingCost: null,
      dependencies: comparison.insights,
      unresolvedCondition: option.id === 'trial' ? '試行期間の手取りの変更額は決定時の記録にありません。' : '',
    }
  }

  if (!['stay', 'lower', 'environment', 'custom'].includes(option.id)) return null
  const monthly = `${option.id}Monthly`
  const oneTime = `${option.id}OneTime`
  const travel = `${option.id}Travel`
  const before = weeklyTime(comparison.inputs.stayTravel, 10_080)
  const oldCost = money('stayMonthly')
  const newCost = money(monthly)
  return {
    option,
    flows: option.id === 'stay' ? [] : [
      makeFlow('引っ越し・初期費用', 'once', 'expense', money(oneTime), oneTime),
      makeFlow('住居・関連生活費の変更', 'monthly', 'expense',
        oldCost === null || newCost === null ? null : newCost - oldCost, 'stayMonthly', monthly),
    ],
    time: {
      before, after: weeklyTime(comparison.inputs[travel], 10_080), unit: '分／週',
      source: option.id === 'stay' ? source('stayTravel') : source('stayTravel', travel),
    },
    recordedIncome: null,
    recordedHousingCost: oldCost,
    dependencies: comparison.insights,
    unresolvedCondition: comparison.inputs[`${option.id}Unknown`]?.trim() ?? '',
  }
}

function weeklyTime(input: string | undefined, max: number): number | null {
  const value = parseYen(input ?? '')
  return isYen(value) && value <= max && !input?.includes('円') ? value : null
}
