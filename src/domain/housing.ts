import type { DecisionComparison } from './decision.ts'
import type { DecisionField, DecisionTheme } from './decisionThemes.ts'
import { formatSignedYen, formatYen, parseYen } from './money.ts'

export const HOUSING_ID = 'housing'
export const HOUSING_TITLE = '住まい・暮らし方を変えたい'

const QUESTIONS = [
  { id: 'workplace', question: '勤務先や通勤の条件で、今の場所に依存していることはありますか？',
    reason: '出社頻度や交通手段が変わると、移動時間や費用も変わることがあります。' },
  { id: 'family', question: '家族や周囲の支援、学校・通院先との距離はどう変わりますか？',
    reason: '近くにある支援や日常の行き先が、暮らしやすさを支えている場合があります。' },
  { id: 'housing', question: '契約や住居の条件で、まだ確かめていないことはありますか？',
    reason: '更新・退去の条件、入居の可否、初期費用は候補を具体化するうえで確認できます。' },
]

const OPTIONS = [
  { id: 'stay', title: '現在の住まいを維持する' },
  { id: 'lower', title: '費用を抑えられる住まいを探す' },
  { id: 'environment', title: '生活環境を重視して住まいを探す' },
  { id: 'custom', title: '別の選択肢を加える（任意）' },
] as const

const MONTHLY = '毎月の費用（円／月）'
const TRAVEL = '通勤・移動（分／週）'
const ONE_TIME = '引っ越し・初期費用（円・一時）'
const BASE_FIELDS = [
  { id: 'stayMonthly', label: '今の住居・関連生活費（円／月）' },
  { id: 'stayTravel', label: '今の通勤・移動（分／週）' },
]

const OPTION_GROUPS = OPTIONS.map(({ id, title }) => ({
  id,
  title,
  custom: id === 'custom',
  fields: [
    ...(id === 'custom' ? [{ id: 'customTitle', label: '自分の案の名前', kind: 'text' as const }] : []),
    ...(id === 'stay' ? [] : [
      { id: `${id}OneTime`, label: ONE_TIME, kind: 'number' as const },
      { id: `${id}Monthly`, label: MONTHLY, kind: 'number' as const },
      { id: `${id}Travel`, label: TRAVEL, kind: 'number' as const },
    ]),
    { id: `${id}Values`, label: '大切にしたいこと・生活環境' },
    { id: `${id}Experience`, label: '続けたい・試したい暮らしの経験' },
    { id: `${id}Unknown`, label: '前提・まだ確かめていないこと' },
  ] satisfies DecisionField[],
}))

export const HOUSING_THEME = {
  id: HOUSING_ID,
  title: HOUSING_TITLE,
  hope: 'どんな暮らしに変えてみたいですか？',
  premise: '今の住まいで守りたい条件はありますか？',
  questions: QUESTIONS,
  numbers: BASE_FIELDS,
  optionGroups: OPTION_GROUPS,
  validate: validateHousing,
  compare: compareHousing,
} satisfies DecisionTheme

export function validateHousing(inputs: Record<string, string>, options = false): string | null {
  const custom = OPTION_GROUPS.find(({ custom }) => custom)
  if (options && !inputs.customTitle?.trim() && custom?.fields.some(({ id }) => inputs[id]?.trim())) {
    return '追加する案の名前を入力してください。'
  }
  const groups = OPTION_GROUPS.filter(({ custom }) => !custom || inputs.customTitle?.trim())
  const fields = options ? groups.flatMap(({ fields }) => fields.filter((field) => field.kind === 'number')) : BASE_FIELDS
  for (const field of fields) {
    const value = inputs[field.id]?.trim()
    if (!value) continue
    const amount = parseYen(value)
    const travel = field.id.endsWith('Travel')
    if (amount === null || (travel && value.includes('円'))) return `${field.label}は0以上の整数で入力してください。`
    if (travel && amount > 10_080) return `${field.label}は1週間の範囲内で入力してください。`
  }
  return null
}

export function compareHousing(inputs: Record<string, string>): DecisionComparison {
  const read = (id: string) => parseYen(inputs[id] ?? '')
  const baseMonthly = read('stayMonthly')
  const baseTravel = read('stayTravel')
  const options = OPTIONS.filter(({ id }) => id !== 'custom' || inputs.customTitle?.trim())
  return {
    themeId: HOUSING_ID,
    title: HOUSING_TITLE,
    inputs: { ...inputs },
    hope: inputs.hope ?? '',
    premise: inputs.premise ?? '',
    insights: QUESTIONS.map(({ id, question }) => ({ question, answer: inputs[id] ?? '' })),
    conditions: [
      { label: '毎月の費用の範囲', value: '家賃と、比較したい関連生活費を各案で同じ範囲にそろえる。一時費用は別に表示する。' },
      { label: '移動時間の範囲', value: '普段の通勤や通学、通院などの往復を同じ週単位で見積もる。' },
      ...options.map(({ id, title }) => ({
        label: `${id === 'custom' ? inputs.customTitle.trim() : title}の前提・未確認事項`,
        value: inputs[`${id}Unknown`]?.trim() || '未確認',
      })),
    ],
    options: options.map(({ id, title }) => {
      const monthly = read(`${id}Monthly`)
      const travel = read(`${id}Travel`)
      const oneTime = read(`${id}OneTime`)
      const monthlyDelta = id !== 'stay' && monthly !== null && baseMonthly !== null
        ? `（現状比 ${formatSignedYen(monthly - baseMonthly)}／月）` : ''
      const travelDelta = id !== 'stay' && travel !== null && baseTravel !== null
        ? `（現状比 ${travel > baseTravel ? '+' : ''}${travel - baseTravel}分／週）` : ''
      return {
        id, title: id === 'custom' ? inputs.customTitle.trim() : title,
        axes: {
          money: `毎月 ${monthly === null ? '未確認' : `${formatYen(monthly)}${monthlyDelta}`}\n引っ越し・初期費用 ${id === 'stay' ? '対象外' : oneTime === null ? '未確認' : formatYen(oneTime)}`,
          time: travel === null ? '通勤・移動は未確認' : `週${travel}分${travelDelta}`,
          values: inputs[`${id}Values`]?.trim() || '未確認',
          experience: inputs[`${id}Experience`]?.trim() || '未確認',
        },
      }
    }),
  }
}
