import type {
  AccountSystem,
  AssetCategory,
  CashflowKind,
  Frequency,
  Liquidity,
  ScenarioPartCategory,
  TemplateKind,
  WidgetId,
} from './types.ts'

export const CATEGORY_LABEL: Record<AssetCategory, string> = {
  cash: '現金',
  ordinary_deposit: '普通預金',
  time_deposit: '定期預金',
  stock: '株式',
  fund: '投資信託・ETF',
  bond: '債券',
  crypto: '暗号資産',
  mutual_aid: '共済',
  retirement: '退職金関連',
  other: 'その他',
  liability: '負債・ローン',
}

export const ACCOUNT_LABEL: Record<AccountSystem, string> = {
  general: '一般',
  nisa: 'NISA',
  ideco: 'iDeCo',
  specified: '特定',
  none: 'なし',
}

export const LIQUIDITY_LABEL: Record<Liquidity, string> = {
  immediate: 'すぐ使える',
  restricted: '制限あり',
  illiquid: '固定的',
}

export const KIND_LABEL: Record<CashflowKind, string> = {
  income: '収入',
  fixed: '固定費',
  variable: '変動費',
  investment: '投資・積立',
}

export const TEMPLATE_KIND_LABEL: Record<TemplateKind, string> = {
  normal: '通常月',
  extra: '臨時支出月',
  custom: '自由',
}

export const WIDGET_LABEL: Record<WidgetId, string> = {
  assetTrend: '総資産推移',
  netWorthTrend: '純資産推移',
  allocation: '資産配分',
  assetList: '資産一覧',
  monthlyCashflow: '月間収支',
  yearlyCashflow: '年間収支',
  investmentStatus: '投資・積立状況',
  emergencyFund: '生活防衛資金',
}

export const UNIMPLEMENTED_WIDGETS: { label: string; phase: string }[] = [
  { label: '理想の資産配分との比較', phase: 'Phase 3' },
  { label: '配当収入', phase: '未実装' },
  { label: '将来資産予測', phase: 'Phase 2' },
  { label: 'シナリオ比較', phase: 'Phase 2' },
  { label: '将来の出費予定', phase: 'Phase 2' },
  { label: 'リスク耐性', phase: 'Phase 3' },
  { label: '目標達成率', phase: 'Phase 2' },
  { label: '家計改善効果', phase: 'Phase 3' },
]

export const PART_CATEGORY_LABEL: Record<ScenarioPartCategory, string> = {
  income: '仕事・収入',
  family: '家族',
  life: '生活',
  investing: '資産形成',
  risk: 'リスク',
  goal: '目標',
  custom: 'その他',
}

export const PART_EXAMPLES: Record<ScenarioPartCategory, string> = {
  income: '昇給、転職、独立、休職、退職',
  family: '結婚、出産、育児、教育、介護',
  life: '住宅、車、引っ越し、旅行、趣味',
  investing: '投資、NISA、iDeCo、預金、配当',
  risk: '失業、病気、相場下落、物価上昇',
  goal: '資産額、早期退職、生活水準',
  custom: '利用者独自の出来事',
}

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  once: '一時',
  monthly: '毎月',
  yearly: '毎年',
}

export const ASSET_CATEGORIES = Object.keys(CATEGORY_LABEL) as AssetCategory[]
export const ACCOUNT_SYSTEMS = Object.keys(ACCOUNT_LABEL) as AccountSystem[]
export const LIQUIDITIES = Object.keys(LIQUIDITY_LABEL) as Liquidity[]
export const CASHFLOW_KINDS = Object.keys(KIND_LABEL) as CashflowKind[]
