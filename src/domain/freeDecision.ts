import { AXES, AXIS_LABEL, type DecisionComparison } from './decision.ts'
import type { DecisionTheme } from './decisionThemes.ts'

export const FREE_THEME_ID = 'free'
export const FREE_QUESTIONS = [
  { id: 'supports', question: 'いまの生活は、誰や何に支えられていますか？', reason: '収入源、住まい、家族や周囲の協力が変わった場合も考えられます。' },
  { id: 'assumption', question: 'まだ確かめていない条件はありますか？', reason: '現状維持にも費用やリスクがあるか確認できます。' },
  { id: 'alternative', question: '別の手段や、小さく試せる方法はありますか？', reason: '取り消せる範囲で試すと、判断を変えられる余地が残ります。' },
  { id: 'options', question: 'それぞれの案で、広がる選択肢と失う選択肢は何ですか？', reason: '時間やお金の余裕と、選び直すコストを比べられます。' },
] as const

export function compareFree(inputs: Record<string, string>, trial: boolean): DecisionComparison {
  const choices = [
    { id: 'stay', title: '今の状況を続ける' },
    { id: 'alternative', title: inputs.alternativeTitle?.trim() || '考えている別の案' },
    ...(trial ? [{ id: 'trial', title: '範囲を決めて試す' }] : []),
  ]
  return {
    themeId: FREE_THEME_ID, title: inputs.topic?.trim() || '自由なテーマ', hope: inputs.hope ?? '', premise: inputs.premise ?? '',
    inputs: { ...inputs, staged: trial ? 'yes' : '' },
    insights: FREE_QUESTIONS.map(({ question, id }) => ({ question, answer: inputs[id] ?? '' })),
    conditions: [],
    options: choices.map((choice) => ({ ...choice, axes: Object.fromEntries(AXES.map((axis) => [
      axis, inputs[`${choice.id}-${axis}`]?.trim() || '未確認',
    ])) as DecisionComparison['options'][number]['axes'] })),
  }
}

export const FREE_THEME: DecisionTheme = {
  id: FREE_THEME_ID, title: '自由なテーマで考える', hope: '実現したいこと', premise: '守りたいこと・いまの前提',
  topic: '考えたいテーマ', questions: FREE_QUESTIONS, numbers: [],
  optionGroups: [{ id: 'stay', title: '今の状況を続ける', fields: AXES.map((axis) => ({ id: `stay-${axis}`, label: AXIS_LABEL[axis] })) },
    { id: 'alternative', title: '考えている別の案', fields: [{ id: 'alternativeTitle', label: '案の名前', kind: 'text' },
      ...AXES.map((axis) => ({ id: `alternative-${axis}`, label: AXIS_LABEL[axis] }))] },
    { id: 'trial', title: '範囲を決めて試す', fields: AXES.map((axis) => ({ id: `trial-${axis}`, label: AXIS_LABEL[axis] })) }],
  suggestion: { optionId: 'trial', title: '小さく試す案を比較に加える', reason: '期間や予算を限定し、元に戻す条件を先に決める方法です。' },
  validate: (inputs) => inputs.topic?.trim() ? null : '考えたいテーマを入力してください。',
  compare: compareFree,
}
