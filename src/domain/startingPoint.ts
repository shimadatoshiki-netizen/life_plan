import { saveAsset, saveTemplate } from './actions.ts'
import { normalTemplate } from './cashflowTargets.ts'
import { createId } from './ids.ts'
import { isYen } from './money.ts'
import { todayIso } from './months.ts'
import type { AppData } from './types.ts'

export interface StartingPointInput {
  confirmed: boolean
  cash: number | null
  income: number | null
  living: number | null
  investment: number | null
}

export function saveStartingPoint(data: AppData, input: StartingPointInput, now = new Date()) {
  const { cash, income, living, investment, confirmed } = input
  const numbers = [cash, income, living, investment]
  if (numbers.every((value) => value === null) || numbers.some((value) => value !== null && !isYen(value))) {
    return { error: 'わかっている金額を1つ以上入力してください。' }
  }
  const entries = [{ name: '月の手取り', kind: 'income' as const, amount: income },
    { name: '月の生活費', kind: 'variable' as const, amount: living },
    { name: '月の積立', kind: 'investment' as const, amount: investment }]
  if (cash !== null && (data.assets.length || data.snapshots.length)) return { error: '記録済みの資産は資産画面から編集してください。' }
  const rows = entries.flatMap(({ amount, ...entry }) => amount === null ? [] : [{
    ...entry, id: createId(), group: '', amount, name: confirmed ? entry.name : `${entry.name}（概算）`,
  }])
  if (rows.length && normalTemplate(data.templates)) return { error: '記録済みの通常月は収支画面から編集してください。' }
  let next = data
  if (cash !== null) {
    const result = saveAsset(next, {
      id: `starting-cash-${createId()}`, name: confirmed ? '現金・すぐ使える預金' : '現金・すぐ使える預金（概算）', category: 'cash',
      accountSystem: 'none', scope: 'personal', institution: '', balance: cash, acquisitionCost: cash,
      marketValue: cash, liquidity: 'immediate', withdrawalNote: '内訳を登録するときは、この合計の中から振り分けてください。',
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

export function splitStartingCash(data: AppData, name: string, amount: number, now = new Date()) {
  const source = data.assets.find((asset) => asset.id.startsWith('starting-cash-') && asset.category === 'cash')
  if (!source || source.balance !== source.marketValue || source.acquisitionCost !== source.marketValue
    || !isYen(amount) || amount === 0 || amount > source.marketValue) {
    return { error: '概算枠の残りの範囲で、振り分ける金額を入力してください。' }
  }
  const updatedOn = todayIso(now)
  const remaining = source.marketValue - amount
  const lowered = saveAsset(data, { ...source, marketValue: remaining, balance: remaining, acquisitionCost: remaining, updatedOn }, 'edit')
  if (!lowered.ok) return { error: lowered.error }
  const detailed = saveAsset(lowered.data, { ...source, id: createId(), name, category: 'ordinary_deposit', withdrawalNote: '',
    marketValue: amount, balance: amount, acquisitionCost: amount, updatedOn }, 'create')
  return detailed.ok ? { data: detailed.data } : { error: detailed.error }
}
