import { shiftMonth, isMonth } from '../domain/months.ts'
import { normalTemplate } from '../domain/cashflowTargets.ts'
import type { Asset, AssetCategory, CashflowItem, CashflowKind, Template } from '../domain/types.ts'
import { isYen } from '../domain/money.ts'

const MARKET: ReadonlySet<AssetCategory> = new Set(['stock', 'fund', 'bond', 'crypto'])

export const PLAN_SCENARIO_ID = 'plan-current'
export const HORIZONS = [5, 10, 20, 30] as const
export type HorizonYears = (typeof HORIZONS)[number]

export interface Opening {
  cash: number
  invested: number
  restricted: number
  flat: number
  debt: number
}

export interface BaselineFlows {
  income: number
  living: number
  investment: number
  source: 'template' | 'month' | 'empty'
}

export interface PlanPoint {
  month: string
  cash: number
  invested: number
  restricted: number
  flat: number
  debt: number
  assets: number
  net: number
}

export interface PlanResult {
  points: PlanPoint[]
  shortfallMonths: number
}

export function openingBalances(assets: Asset[]): Opening {
  const opening: Opening = { cash: 0, invested: 0, restricted: 0, flat: 0, debt: 0 }
  for (const asset of assets) {
    const amount = asset.marketValue
    if (asset.category === 'liability') {
      opening.debt += amount
      continue
    }
    if (asset.liquidity === 'immediate') {
      opening.cash += amount
      continue
    }
    if (MARKET.has(asset.category) && asset.accountSystem !== 'ideco') {
      opening.invested += amount
      continue
    }
    if (asset.category === 'other') {
      opening.flat += amount
      continue
    }
    opening.restricted += amount
  }
  return opening
}

export function baselineFlows(templates: Template[], items: CashflowItem[]): BaselineFlows {
  const normal = normalTemplate(templates)
  if (normal) return { ...sumFlows(normal.items), source: 'template' }
  const month = [...items.map((item) => item.month)].filter(isMonth).sort().at(-1)
  if (!month) return { income: 0, living: 0, investment: 0, source: 'empty' }
  return { ...sumFlows(items.filter((item) => item.month === month)), source: 'month' }
}

export function project(input: {
  asOfMonth: string
  opening: Opening
  income: number
  living: number
  investment: number
  expectedReturnBps: number
  horizonYears: number
  cashChanges?: ReadonlyMap<string, number>
  monthlyPoints?: boolean
}): PlanResult {
  let { cash, invested, restricted } = input.opening
  const { flat, debt } = input.opening
  const points = [toPoint(input.asOfMonth, cash, invested, restricted, flat, debt)]
  let shortfallMonths = 0
  const monthly = input.expectedReturnBps / 10000 / 12
  const steps = input.horizonYears * 12
  for (let step = 1; step <= steps; step += 1) {
    const month = shiftMonth(input.asOfMonth, step)
    cash += input.income - input.living - input.investment + (input.cashChanges?.get(month) ?? 0)
    if (cash < 0) shortfallMonths += 1
    invested = Math.round((invested + input.investment) * (1 + monthly))
    restricted = Math.round(restricted * (1 + monthly))
    if (input.monthlyPoints || step % 12 === 0) points.push(toPoint(month, cash, invested, restricted, flat, debt))
  }
  return { points, shortfallMonths }
}

export function isReturnBps(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2000
}

export function isHorizon(value: number): value is HorizonYears {
  return HORIZONS.some((years) => years === value)
}

export function validPlanAmounts(income: number, living: number, investment: number): boolean {
  return isYen(income) && isYen(living) && isYen(investment)
}

function sumFlows(lines: { kind: CashflowKind; amount: number }[]): Pick<BaselineFlows, 'income' | 'living' | 'investment'> {
  let income = 0
  let fixed = 0
  let variable = 0
  let investment = 0
  for (const line of lines) {
    if (line.kind === 'income') income += line.amount
    else if (line.kind === 'fixed') fixed += line.amount
    else if (line.kind === 'variable') variable += line.amount
    else investment += line.amount
  }
  return { income, living: fixed + variable, investment }
}

function toPoint(month: string, cash: number, invested: number, restricted: number, flat: number, debt: number): PlanPoint {
  const assets = cash + invested + restricted + flat
  return { month, cash, invested, restricted, flat, debt, assets, net: assets - debt }
}
