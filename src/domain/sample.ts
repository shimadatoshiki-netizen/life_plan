import { defaultDashboard } from './dashboard.ts'
import type { AppData, Asset, AssetCategory, AssetSnapshot, CashflowItem, CashflowKind, Liquidity, RecurringItem, Template } from './types.ts'

const MONTHS = ['2026-09', '2026-10', '2026-11', '2026-12'] as const

interface Holding {
  id: string
  name: string
  category: AssetCategory
  accountSystem: Asset['accountSystem']
  institution: string
  liquidity: Liquidity
  withdrawalNote: string
  values: number[]
}

const holdings: Holding[] = [
  {
    id: 'asset-cash',
    name: '手元の現金',
    category: 'cash',
    accountSystem: 'none',
    institution: '手元',
    liquidity: 'immediate',
    withdrawalNote: '',
    values: [180_000, 180_000, 180_000, 180_000],
  },
  {
    id: 'asset-bank',
    name: 'メイン銀行',
    category: 'ordinary_deposit',
    accountSystem: 'general',
    institution: 'みどり銀行',
    liquidity: 'immediate',
    withdrawalNote: '',
    values: [1_300_000, 1_350_000, 1_390_000, 1_420_000],
  },
  {
    id: 'asset-time',
    name: '定期預金',
    category: 'time_deposit',
    accountSystem: 'general',
    institution: 'みどり銀行',
    liquidity: 'restricted',
    withdrawalNote: '満期前の解約は利息が減る',
    values: [500_000, 500_000, 500_000, 500_000],
  },
  {
    id: 'asset-stock',
    name: '国内株式',
    category: 'stock',
    accountSystem: 'specified',
    institution: 'みどり証券',
    liquidity: 'restricted',
    withdrawalNote: '売却して現金化するまで数日かかる',
    values: [1_050_000, 1_100_000, 1_150_000, 1_200_000],
  },
  {
    id: 'asset-nisa',
    name: '全世界株式',
    category: 'fund',
    accountSystem: 'nisa',
    institution: 'みどり証券',
    liquidity: 'restricted',
    withdrawalNote: '売却はできる。非課税枠の再利用はできない',
    values: [1_580_000, 1_650_000, 1_720_000, 1_800_000],
  },
  {
    id: 'asset-ideco',
    name: '外国株式',
    category: 'fund',
    accountSystem: 'ideco',
    institution: 'みどり銀行',
    liquidity: 'illiquid',
    withdrawalNote: '原則60歳まで引き出し不可',
    values: [860_000, 880_000, 880_000, 900_000],
  },
  {
    id: 'asset-house',
    name: '自宅',
    category: 'other',
    accountSystem: 'none',
    institution: '',
    liquidity: 'illiquid',
    withdrawalNote: '売却しないと現金にならない',
    values: [28_000_000, 28_000_000, 28_000_000, 28_000_000],
  },
  {
    id: 'asset-loan',
    name: '住宅ローン',
    category: 'liability',
    accountSystem: 'none',
    institution: 'みどり銀行',
    liquidity: 'illiquid',
    withdrawalNote: '返済義務がある',
    values: [22_240_000, 22_160_000, 22_080_000, 22_000_000],
  },
]

type FlowLine = [string, string, CashflowKind, number, string?]

function flow(month: string, line: FlowLine): CashflowItem {
  const [suffix, name, kind, amount, group = ''] = line
  return {
    id: `cf-${month}-${suffix}`,
    month,
    name,
    group,
    kind,
    amount,
    status: 'confirmed',
    source: 'manual',
    scope: 'personal',
  }
}

const phoneLines: FlowLine[] = [
  ['mobile', 'スマホ', 'fixed', 5_000, '通信費'],
  ['net', '自宅のネット', 'fixed', 3_000, '通信費'],
]

const normalLines: FlowLine[] = [
  ['salary', '給与手取り', 'income', 320_000],
  ['rent', '住居費', 'fixed', 90_000],
  ...phoneLines,
  ['insurance', '保険料', 'fixed', 12_000],
  ['food', '食費', 'variable', 55_000],
  ['goods', '日用品', 'variable', 25_000],
  ['nisa', 'つみたてNISA', 'investment', 80_000],
  ['ideco', 'iDeCo', 'investment', 20_000],
]

function monthItems(month: string, lines: FlowLine[]): CashflowItem[] {
  return lines.map((line) => flow(month, line))
}

function assetsFrom(holdingsIn: Holding[]): Asset[] {
  return holdingsIn.map((holding) => {
    const latest = holding.values.at(-1) ?? 0
    return {
      id: holding.id,
      name: holding.name,
      category: holding.category,
      accountSystem: holding.accountSystem,
      scope: 'personal',
      institution: holding.institution,
      balance: latest,
      acquisitionCost: latest,
      marketValue: latest,
      liquidity: holding.liquidity,
      withdrawalNote: holding.withdrawalNote,
      updatedOn: '2026-12-01',
    }
  })
}

function snapshotsFrom(holdingsIn: Holding[]): AssetSnapshot[] {
  return holdingsIn.flatMap((holding) =>
    MONTHS.map((month, index) => ({
      id: `snap-${holding.id}-${month}`,
      assetId: holding.id,
      month,
      marketValue: holding.values[index] ?? 0,
      balance: holding.values[index] ?? 0,
      recordedOn: `${month}-01`,
      category: holding.category,
      liquidity: holding.liquidity,
    })),
  )
}

function recurringFrom(): RecurringItem[] {
  return normalLines.map(([suffix, name, kind, amount, group = '']) => ({
    id: `rec-${suffix}`,
    name,
    group,
    kind,
    amount,
    active: true,
    scope: 'personal',
  }))
}

function templateItems(prefix: string, lines: FlowLine[]) {
  return lines.map(([suffix, name, kind, amount, group = '']) => ({ id: `ti-${prefix}-${suffix}`, name, group, kind, amount }))
}

const templates: Template[] = [
  { id: 'tpl-normal', name: '通常月', kind: 'normal', items: templateItems('normal', normalLines) },
  {
    id: 'tpl-extra',
    name: '臨時支出月',
    kind: 'extra',
    items: templateItems('extra', [...normalLines, ['trip', '旅行', 'variable', 80_000]]),
  },
]

export function createSampleData(): AppData {
  const september: FlowLine[] = [
    ['salary', '給与手取り', 'income', 310_000],
    ['rent', '住居費', 'fixed', 90_000],
    ...phoneLines,
    ['insurance', '保険料', 'fixed', 12_000],
    ['food', '食費', 'variable', 45_000],
    ['goods', '日用品', 'variable', 25_000],
    ['nisa', 'つみたてNISA', 'investment', 70_000],
    ['ideco', 'iDeCo', 'investment', 20_000],
  ]
  const november: FlowLine[] = [
    ['salary', '給与手取り', 'income', 320_000],
    ['rent', '住居費', 'fixed', 90_000],
    ...phoneLines,
    ['insurance', '保険料', 'fixed', 12_000],
    ['food', '食費', 'variable', 50_000],
    ['goods', '日用品', 'variable', 25_000],
    ['nisa', 'つみたてNISA', 'investment', 80_000],
    ['ideco', 'iDeCo', 'investment', 20_000],
  ]
  return {
    version: 7,
    decisions: [],
    appliedParts: [],
    lifeEvents: [],
    planSnapshots: [],
    eventExecutions: [],
    dataset: 'sample',
    theme: 'light',
    assets: assetsFrom(holdings),
    snapshots: snapshotsFrom(holdings),
    items: [
      ...monthItems('2026-09', september),
      ...monthItems('2026-10', [...normalLines, ['trip', '旅行', 'variable', 80_000]]),
      ...monthItems('2026-11', november),
      ...monthItems('2026-12', normalLines),
    ],
    recurring: recurringFrom(),
    templates,
    dashboard: defaultDashboard(),
    scenarios: [],
    history: [
      {
        id: 'hist-sample',
        at: '2026-12-01T00:00:00.000Z',
        summary: 'サンプルの資産と収支を用意しました',
      },
    ],
  }
}

export function createEmptyData(theme: AppData['theme'] = 'light'): AppData {
  return {
    version: 7,
    decisions: [],
    appliedParts: [],
    lifeEvents: [],
    planSnapshots: [],
    eventExecutions: [],
    dataset: 'real',
    theme,
    assets: [],
    snapshots: [],
    items: [],
    recurring: [],
    templates: [],
    dashboard: defaultDashboard(),
    scenarios: [],
    history: [],
  }
}
