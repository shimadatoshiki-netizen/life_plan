import type { AccountSystem, Asset, AssetCategory, AssetSnapshot } from './types.ts'

export interface AmountGroup<Key extends string> {
  key: Key
  amount: number
}

export interface Totals {
  assets: number
  liabilities: number
  net: number
  liquid: number
  byCategory: AmountGroup<AssetCategory>[]
  byAccount: AmountGroup<AccountSystem>[]
  nisa: number
  ideco: number
}

export interface TrendPoint {
  month: string
  total: number
  net: number
  liquid: number
}

const liability = (category: AssetCategory) => category === 'liability'

export function totals(assets: Asset[]): Totals {
  const holdings = assets.filter((asset) => !liability(asset.category))
  const debts = assets.filter((asset) => liability(asset.category))
  const assetsTotal = sum(holdings.map((asset) => asset.marketValue))
  const liabilities = sum(debts.map((asset) => asset.marketValue))
  return {
    assets: assetsTotal,
    liabilities,
    net: assetsTotal - liabilities,
    liquid: sum(holdings.filter((asset) => asset.liquidity === 'immediate').map((asset) => asset.marketValue)),
    byCategory: group(holdings, (asset) => asset.category),
    byAccount: group(holdings, (asset) => asset.accountSystem),
    nisa: sum(holdings.filter((asset) => asset.accountSystem === 'nisa').map((asset) => asset.marketValue)),
    ideco: sum(holdings.filter((asset) => asset.accountSystem === 'ideco').map((asset) => asset.marketValue)),
  }
}

export function monthSeries(snapshots: AssetSnapshot[]): TrendPoint[] {
  const months = [...new Set(snapshots.map((snapshot) => snapshot.month))].sort()
  const ids = [...new Set(snapshots.map((snapshot) => snapshot.assetId))]
  return months.map((month) => {
    let total = 0
    let debt = 0
    let liquid = 0
    for (const id of ids) {
      const snapshot = latestAtOrBefore(snapshots, id, month)
      if (!snapshot) continue
      if (liability(snapshot.category)) debt += snapshot.marketValue
      else {
        total += snapshot.marketValue
        if (snapshot.liquidity === 'immediate') liquid += snapshot.marketValue
      }
    }
    return { month, total, net: total - debt, liquid }
  })
}

export function compareWithPrior(points: TrendPoint[], field: 'total' | 'net'): { delta: number; previous: number } | null {
  if (points.length < 2) return null
  const latest = points.at(-1)
  const previous = points.at(-2)
  if (!latest || !previous) return null
  return { delta: latest[field] - previous[field], previous: previous[field] }
}

export function compareWithYearAgo(points: TrendPoint[], field: 'total' | 'net'): { delta: number; previous: number } | null {
  const latest = points.at(-1)
  if (!latest) return null
  const target = shiftYear(latest.month)
  const previous = points.find((point) => point.month === target)
  if (!previous) return null
  return { delta: latest[field] - previous[field], previous: previous[field] }
}

function shiftYear(month: string): string {
  const year = Number(month.slice(0, 4)) - 1
  return `${year}${month.slice(4)}`
}

function latestAtOrBefore(snapshots: AssetSnapshot[], assetId: string, month: string): AssetSnapshot | null {
  const found = snapshots
    .filter((snapshot) => snapshot.assetId === assetId && snapshot.month <= month)
    .sort((a, b) => a.month.localeCompare(b.month))
  return found.at(-1) ?? null
}

function group<Key extends string>(assets: Asset[], keyOf: (asset: Asset) => Key): AmountGroup<Key>[] {
  const amounts = new Map<Key, number>()
  for (const asset of assets) {
    const key = keyOf(asset)
    amounts.set(key, (amounts.get(key) ?? 0) + asset.marketValue)
  }
  return [...amounts.entries()]
    .map(([key, amount]) => ({ key, amount }))
    .sort((a, b) => b.amount - a.amount)
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

export function emergencyMonths(liquid: number, living: number): number | null {
  if (living <= 0) return null
  return liquid / living
}
