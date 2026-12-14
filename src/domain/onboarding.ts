import { isYen } from './money.ts'

export const ONBOARDING_DRAFT_KEY = 'asset-plan.onboarding-draft.v1'

export const INTERESTS = [
  { id: 'assets', label: '今の資産を把握したい', href: '#/assets' },
  { id: 'future-money', label: '将来のお金を考えたい', href: '#/scenario' },
  { id: 'time', label: '自由な時間を増やしたい', href: '#/analysis?focus=life' },
  { id: 'work', label: '働き方を考えたい', href: '#/scenario?decision=work-time' },
  { id: 'family-home', label: '家族や住まいについて考えたい', href: '#/scenario?decision=housing' },
  { id: 'experience', label: '趣味・学習・経験を大切にしたい', href: '#/scenario?decision=free&topic=趣味や学びに使う時間を考える' },
  { id: 'insight', label: '自分では気づいていないことを知りたい', href: '#/analysis?focus=life' },
] as const

export type Interest = (typeof INTERESTS)[number]['id']

export type OnboardingState =
  | { status: 'pending'; id: string }
  | { status: 'completed'; age: number | null; interests: Interest[] }

export const MONEY_FIELDS = ['cash', 'invested', 'debt', 'income', 'living', 'investment'] as const
export type MoneyField = typeof MONEY_FIELDS[number]
export type OnboardingFields = Record<MoneyField | 'age', string>

export interface OnboardingDraft {
  session: string | null
  step: 0 | 1 | 2 | 3
  fields: OnboardingFields
  interests: Interest[]
}

export function emptyDraft(session: string | null): OnboardingDraft {
  return { session, step: 0, fields: { age: '', cash: '', invested: '', debt: '', income: '', living: '', investment: '' }, interests: [] }
}

export function parseDraft(raw: string | null, session: string | null): OnboardingDraft {
  try {
    const draft: unknown = raw === null ? null : JSON.parse(raw)
    if (record(draft) && draft.session === session && (draft.step === 0 || draft.step === 1 || draft.step === 2 || draft.step === 3)
      && record(draft.fields) && isInterests(draft.interests)) {
      const fields = draft.fields
      if (['age', ...MONEY_FIELDS].every((key) => typeof fields[key] === 'string')) {
        return { session, step: draft.step, interests: draft.interests, fields: fields as OnboardingFields }
      }
    }
  } catch {
    // An unreadable draft must not interfere with saved records.
  }
  return emptyDraft(session)
}

export function isInterests(value: unknown): value is Interest[] {
  return Array.isArray(value) && new Set(value).size === value.length
    && value.every((id) => INTERESTS.some((interest) => interest.id === id))
}

export function isAge(value: unknown): value is number | null {
  return value === null || typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 130
}

export function isOnboardingState(value: unknown): value is OnboardingState | null {
  if (value === null) return true
  if (!record(value)) return false
  return value.status === 'pending' ? typeof value.id === 'string' && value.id.length > 0
    : value.status === 'completed' && isAge(value.age) && isInterests(value.interests)
}

function normalize(text: string) {
  return text.trim().normalize('NFKC')
}

function manToYen(text: string): number | null | undefined {
  const input = normalize(text)
  if (!input) return null
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,4})?|\.\d{1,4})$/.test(input)) return undefined
  const [whole, decimal = ''] = input.replaceAll(',', '').split('.')
  const yen = Number(whole + decimal.padEnd(4, '0'))
  return isYen(yen) ? yen : undefined
}

export type OnboardingValues = Record<MoneyField, number | null> & { age: number | null }

export function parseOnboardingFields(fields: OnboardingFields): OnboardingValues | { error: string; field: keyof OnboardingFields } {
  const amounts: Record<MoneyField, number | null> = { cash: null, invested: null, debt: null, income: null, living: null, investment: null }
  for (const key of MONEY_FIELDS) {
    const amount = manToYen(fields[key])
    if (amount === undefined) return { error: '金額は0以上の数値を万円単位で入力してください。小数第4位まで入力できます。', field: key } as const
    amounts[key] = amount
  }
  if (!Number.isSafeInteger((amounts.cash ?? 0) + (amounts.invested ?? 0))) {
    return { error: '金融資産の合計が扱える範囲を超えています。', field: 'invested' }
  }
  if (!Number.isSafeInteger((amounts.living ?? 0) + (amounts.investment ?? 0))) {
    return { error: '生活費と投資積立の合計が扱える範囲を超えています。', field: 'investment' }
  }
  const ageText = normalize(fields.age)
  const age = ageText === '' ? null : /^\d+$/.test(ageText) ? Number(ageText) : undefined
  if (!isAge(age)) return { error: '年齢は0〜130の整数で入力してください。', field: 'age' } as const
  return { age, ...amounts }
}

export function onboardingSummary(input: Record<MoneyField, number | null>) {
  const knownAssets = [input.cash, input.invested].filter((amount): amount is number => amount !== null)
  const sum = knownAssets.reduce((total, amount) => total + amount, 0)
  const enteredAssets = knownAssets.length && Number.isSafeInteger(sum) ? sum : null
  const finance = knownAssets.length === 2 ? enteredAssets : null
  const difference = finance !== null && input.debt !== null ? finance - input.debt : null
  const remaining = input.income !== null && input.living !== null && input.investment !== null
    ? input.income - input.living - input.investment : null
  return { enteredAssets, finance, difference, remaining: remaining !== null && Number.isSafeInteger(remaining) ? remaining : null }
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
