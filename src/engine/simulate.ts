import type { Asset, CashflowItem, ScenarioPart } from '../domain/types.ts'

/** 計算仕様は docs/SPEC.md の第5節。Phase 1 では実行しない。 */
export interface SimulationInput {
  asOfMonth: string
  assets: Asset[]
  items: CashflowItem[]
  parts: ScenarioPart[]
  assumptions: {
    expectedReturnBps: number
    inflationBps: number
  }
  horizonYears: number
}

export interface SimulationResult {
  implemented: false
  reason: string
  omissions: readonly string[]
}

export const SIMULATION_OMISSIONS = [
  '日本の所得税、住民税、金融所得課税、NISA と iDeCo の税制の詳細',
  '公的年金、退職金課税',
  '物価変動の品目別の反映',
  '社会保険料の段階的な変化',
  '金融機関の実際の価格と為替',
] as const

export function simulate(_input: SimulationInput): SimulationResult {
  return {
    implemented: false,
    reason: 'シミュレーションは Phase 2 で実装します。この関数は将来の金額を計算しません。',
    omissions: SIMULATION_OMISSIONS,
  }
}
