import { saveAsset, saveTemplate } from './actions.ts'
import { normalTemplate } from './cashflowTargets.ts'
import { createEmptyData } from './emptyData.ts'
import { isInterests, parseOnboardingFields, type OnboardingDraft } from './onboarding.ts'
import { createId } from './ids.ts'
import { isYen } from './money.ts'
import { todayIso } from './months.ts'
import type { AppData, Asset } from './types.ts'

export interface StartingPointInput {
  confirmed: boolean
  cash: number | null
  invested?: number | null
  debt?: number | null
  income: number | null
  living: number | null
  investment: number | null
}

const STARTING_ASSETS = {
  cash: { name: '現金・すぐ使える預金', category: 'cash', detail: 'ordinary_deposit', liquidity: 'immediate' },
  invested: { name: '投資資産', category: 'fund', detail: 'fund', liquidity: 'restricted' },
  debt: { name: '借入・ローン残高', category: 'liability', detail: 'liability', liquidity: 'illiquid' },
} as const
const STARTING_KEYS = ['cash', 'invested', 'debt'] as const

export function startingAssetType(asset: Asset) {
  return STARTING_KEYS.find((key) => asset.id.startsWith(`starting-${key}-`) && asset.category === STARTING_ASSETS[key].category)
}

export function createOnboardedData(draft: OnboardingDraft, theme: AppData['theme'] = 'light', now = new Date()):
  { data: AppData } | { error: string } {
  const fields = parseOnboardingFields(draft.fields)
  if ('error' in fields) return { error: fields.error }
  if (draft.step !== 3 || !isInterests(draft.interests)) return { error: '入力内容を確認してください。' }
  const { age, ...input } = fields
  const empty: AppData = { ...createEmptyData(theme), onboarding: { status: 'completed', age, interests: [...draft.interests] } }
  if (Object.values(input).every((amount) => amount === null)) return { data: empty }
  return saveStartingPoint(empty, { ...input, confirmed: false }, now)
}

export function saveStartingPoint(data: AppData, input: StartingPointInput, now = new Date()): { data: AppData } | { error: string } {
  const { cash, income, living, investment, confirmed } = input
  const assets = { cash, invested: input.invested ?? null, debt: input.debt ?? null }
  const numbers = [...Object.values(assets), income, living, investment]
  if (numbers.every((value) => value === null) || numbers.some((value) => value !== null && !isYen(value))) {
    return { error: 'わかっている金額を1つ以上入力してください。' }
  }
  const entries = [{ name: '月の手取り', kind: 'income' as const, amount: income },
    { name: '月の生活費', kind: 'variable' as const, amount: living },
    { name: '月の積立', kind: 'investment' as const, amount: investment }]
  if (Object.values(assets).some((amount) => amount !== null) && (data.assets.length || data.snapshots.length)) return { error: '記録済みの資産は資産画面から編集してください。' }
  const rows = entries.flatMap(({ amount, ...entry }) => amount === null ? [] : [{
    ...entry, id: createId(), group: '', amount, name: confirmed ? entry.name : `${entry.name}（概算）`,
  }])
  if (rows.length && normalTemplate(data.templates)) return { error: '記録済みの通常月は収支画面から編集してください。' }
  let next = data
  for (const key of STARTING_KEYS) {
    const amount = assets[key]
    if (amount === null) continue
    const { category, name, liquidity } = STARTING_ASSETS[key]
    const result = saveAsset(next, {
      id: `starting-${key}-${createId()}`, name: confirmed ? name : `${name}（概算）`, category,
      accountSystem: 'none', scope: 'personal', institution: '', balance: amount, acquisitionCost: amount,
      marketValue: amount, liquidity, withdrawalNote: '内訳を登録するときは、この枠から振り分けてください。',
      updatedOn: todayIso(now),
    }, 'create')
    if (!result.ok) return { error: result.error }
    next = result.data
  }
  if (rows.length) {
    const result = saveTemplate(next, { id: createId(), name: confirmed ? '通常月' : '通常月（概算）', kind: 'normal', items: rows })
    if (!result.ok) return { error: result.error }
    next = result.data
  }
  return { data: next }
}

export function splitStartingAsset(data: AppData, id: string, name: string, amount: number, now = new Date()):
  { data: AppData } | { error: string } {
  const source = data.assets.find((asset) => asset.id === id)
  const key = source && startingAssetType(source)
  if (!source || !key || source.balance !== source.marketValue || source.acquisitionCost !== source.marketValue
    || !isYen(amount) || amount === 0 || amount > source.marketValue) {
    return { error: '概算枠の残りの範囲で、振り分ける金額を入力してください。' }
  }
  const updatedOn = todayIso(now)
  const remaining = source.marketValue - amount
  const lowered = saveAsset(data, { ...source, marketValue: remaining, balance: remaining, acquisitionCost: remaining, updatedOn }, 'edit')
  if (!lowered.ok) return { error: lowered.error }
  const detailed = saveAsset(lowered.data, { ...source, id: createId(), name, category: STARTING_ASSETS[key].detail, withdrawalNote: '',
    marketValue: amount, balance: amount, acquisitionCost: amount, updatedOn }, 'create')
  return detailed.ok ? { data: detailed.data } : { error: detailed.error }
}
