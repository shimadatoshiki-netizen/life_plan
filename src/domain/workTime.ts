import type { DecisionComparison } from './decision.ts'
import { formatSignedYen, formatYen, parseYen } from './money.ts'
import type { Template } from './types.ts'

export const WORK_TIME_ID = 'work-time'
export const WORK_TIME_TITLE = '働く時間を減らしたい'

export const WORK_TIME_QUESTIONS = [
  { id: 'employment', question: '時短にすると、手取りや福利厚生はどう変わりそうですか？',
    reason: '勤務時間と一緒に、収入や制度の利用条件が変わることがあります。' },
  { id: 'workload', question: '今の仕事の量や、周囲の支援はどう変わりそうですか？',
    reason: '仕事の量や支援が変わらないと、想定した時間を確保できないことがあります。' },
] as const

export const WORK_TIME_NUMBERS = [
  { id: 'income', label: '今の手取り（円／月）' },
  { id: 'living', label: '今の生活費（円／月）' },
  { id: 'investment', label: '今の積立（円／月）' },
  { id: 'reduction', label: '時短で減る手取りの見込み（円／月）' },
  { id: 'hours', label: '今の勤務時間（時間／週）' },
  { id: 'newHours', label: '時短後の勤務時間（時間／週）' },
] as const

export function normalMonthInputs(template: Template): Record<string, string> {
  const income = template.items.filter((item) => item.kind === 'income')
  const living = template.items.filter((item) => item.kind === 'fixed' || item.kind === 'variable')
  const investment = template.items.filter((item) => item.kind === 'investment')
  return Object.fromEntries(Object.entries({ income, living, investment }).map(([key, items]) => {
    const sum = items.reduce((total, item) => total + item.amount, 0)
    return [key, items.length > 0 && Number.isSafeInteger(sum) ? String(sum) : '']
  }))
}

export const WORK_TIME_THEME = {
  id: WORK_TIME_ID,
  title: WORK_TIME_TITLE,
  hope: '時間ができたら、何をしたいですか？',
  premise: '今の働き方で守りたい条件はありますか？',
  questions: WORK_TIME_QUESTIONS,
  numbers: WORK_TIME_NUMBERS,
  optionNotes: [
    { id: 'stayValues', label: '現状維持で大切にできること' },
    { id: 'changeValues', label: '時短で大切にできること' },
    { id: 'stayExperience', label: '現状維持で続けたい経験' },
    { id: 'changeExperience', label: '時短で得たい経験' },
  ],
  suggestion: {
    optionId: 'trial',
    title: '期間を決めて試す案も比べる',
    reason: '長期の変更を決める前に、勤務条件や時間の使い方を確認できます。',
  },
  templateFields: ['income', 'living', 'investment'],
  templateInputs: normalMonthInputs,
  validate: validateWorkTime,
  compare: compareWorkTime,
}

export function validateWorkTime(inputs: Record<string, string>): string | null {
  for (const { id, label } of WORK_TIME_NUMBERS) {
    if (inputs[id]?.trim() && parseYen(inputs[id]) === null) return `${label}は0以上の整数で入力してください。`
  }
  const hours = number(inputs, 'hours')
  const next = number(inputs, 'newHours')
  const income = number(inputs, 'income')
  const reduction = number(inputs, 'reduction')
  if ((hours ?? 0) > 168 || (next ?? 0) > 168) return '勤務時間は週168時間以内で入力してください。'
  if (hours !== null && next !== null && next > hours) return '時短後の勤務時間は今の勤務時間以下にしてください。'
  if (income !== null && reduction !== null && reduction > income) return '手取りの減少額は今の手取り以下にしてください。'
  return null
}

export function compareWorkTime(inputs: Record<string, string>, staged: boolean): DecisionComparison {
  const income = number(inputs, 'income')
  const living = number(inputs, 'living')
  const investment = number(inputs, 'investment')
  const reduction = number(inputs, 'reduction')
  const hours = number(inputs, 'hours')
  const next = number(inputs, 'newHours')
  const cash = income !== null && living !== null && investment !== null ? income - living - investment : null
  const adjusted = cash !== null && reduction !== null ? cash - reduction : null
  const cashText = (value: number | null) => value !== null && Number.isSafeInteger(value)
    ? `月の現金収支 ${formatSignedYen(value)}` : '月の現金収支は算出不可'
  const timeText = (value: number | null) => value === null ? '勤務時間は未入力' : `勤務は週${value}時間`
  return {
    themeId: WORK_TIME_ID, title: WORK_TIME_TITLE, inputs: { ...inputs, staged: staged ? 'yes' : '' },
    hope: inputs.hope ?? '', premise: inputs.premise ?? '',
    insights: WORK_TIME_QUESTIONS.map(({ id, question }) => ({ question, answer: inputs[id] ?? '' })),
    conditions: [
      ...WORK_TIME_NUMBERS.map(({ id, label }) => {
        const value = number(inputs, id)
        return { label, value: value === null ? '未入力' : id === 'hours' || id === 'newHours' ? `${value}時間` : formatYen(value) }
      }),
      { label: '収支の前提', value: inputs.source
        ? `${inputs.source}を参照。生活費と積立は両案で同額。`
        : 'この比較の入力値を使用。生活費と積立は両案で同額。' },
    ],
    options: [
      { id: 'stay', title: '現状維持', axes: {
        money: cashText(cash), time: timeText(hours),
        values: inputs.stayValues || '今の働き方で守れていることを考える',
        experience: inputs.stayExperience || '今の働き方で続けたい経験を考える',
      } },
      { id: 'reduce', title: '勤務時間を減らす', axes: {
        money: cashText(adjusted),
        time: hours !== null && next !== null ? `${timeText(next)}。勤務時間が週${hours - next}時間減る` : timeText(next),
        values: inputs.changeValues || '時間を確保することで大切にできることを考える',
        experience: inputs.changeExperience || '空いた時間で試したいことを考える',
      } },
      ...(staged ? [{ id: 'trial', title: '期間を決めて試す', axes: {
        money: '試行中の給与と支出を確認する', time: '期間・勤務時間・仕事量の調整を相談する',
        values: '元の働き方に戻せる条件を確認する', experience: '変化した時間の使い方を試す',
      } }] : []),
    ],
  }
}

function number(inputs: Record<string, string>, key: string): number | null {
  return parseYen(inputs[key] ?? '')
}
