import type { Asset } from '../domain/types.ts'
import { isMonth } from '../domain/months.ts'
import { isHorizon, isReturnBps, openingBalances, project, validPlanAmounts, type PlanPoint } from './plan.ts'

/** 計算仕様は docs/SPEC.md の第5節。インフレ・税制・年金は掛けない。 */
export interface SimulationInput {
  asOfMonth: string
  assets: Asset[]
  income: number
  living: number
  investment: number
  assumptions: {
    expectedReturnBps: number
    inflationBps: number
  }
  horizonYears: number
  cashChanges?: ReadonlyMap<string, number>
  monthlyPoints?: boolean
}

export interface SimulationResult {
  implemented: boolean
  reason: string
  omissions: readonly string[]
  points: PlanPoint[]
  shortfallMonths: number
}

export const SIMULATION_OMISSIONS = [
  '日本の所得税、住民税、金融所得課税、NISA と iDeCo の税制の詳細',
  '公的年金の自動算定と退職金課税',
  '物価変動の品目別の反映。物価上昇の簡易試算は分析画面で扱う',
  '社会保険料の段階的な変化',
  '金融機関の実際の価格と為替',
  '住宅などその他資産の値上がり',
  'ローン返済による負債の減少。返済額の概算は分析画面で扱う',
] as const

export function simulate(input: SimulationInput): SimulationResult {
  const empty = { points: [], shortfallMonths: 0, omissions: SIMULATION_OMISSIONS }
  if (!isMonth(input.asOfMonth) || !isHorizon(input.horizonYears)) {
    return { implemented: false, reason: '期間が正しくありません', ...empty }
  }
  if (!validPlanAmounts(input.income, input.living, input.investment) || !isReturnBps(input.assumptions.expectedReturnBps)) {
    return { implemented: false, reason: '金額か利回りが正しくありません', ...empty }
  }
  const projected = project({
    asOfMonth: input.asOfMonth,
    opening: openingBalances(input.assets),
    income: input.income,
    living: input.living,
    investment: input.investment,
    expectedReturnBps: input.assumptions.expectedReturnBps,
    horizonYears: input.horizonYears,
    cashChanges: input.cashChanges,
    monthlyPoints: input.monthlyPoints,
  })
  return {
    implemented: true,
    reason: '',
    omissions: SIMULATION_OMISSIONS,
    points: projected.points,
    shortfallMonths: projected.shortfallMonths,
  }
}
