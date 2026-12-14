import type { DecisionRecord } from './decision.ts'
import type { OnboardingState } from './onboarding.ts'
import type { EventExecution, PlanSnapshot } from './planRecords.ts'
import type { LifeEvent } from './lifeEvents.ts'
import type { AppliedScenarioPart } from './scenarioParts.ts'

export type Yen = number

export type AssetCategory =
  | 'cash'
  | 'ordinary_deposit'
  | 'time_deposit'
  | 'stock'
  | 'fund'
  | 'bond'
  | 'crypto'
  | 'mutual_aid'
  | 'retirement'
  | 'other'
  | 'liability'

export type AccountSystem = 'general' | 'nisa' | 'ideco' | 'specified' | 'none'

export type Liquidity = 'immediate' | 'restricted' | 'illiquid'

export type Scope = 'personal' | 'household'

export type Dataset = 'sample' | 'real'

export type Theme = 'light' | 'dark'

export interface Asset {
  id: string
  name: string
  category: AssetCategory
  accountSystem: AccountSystem
  scope: Scope
  institution: string
  balance: Yen
  acquisitionCost: Yen
  marketValue: Yen
  liquidity: Liquidity
  withdrawalNote: string
  updatedOn: string
}

export interface AssetSnapshot {
  id: string
  assetId: string
  month: string
  marketValue: Yen
  balance: Yen
  recordedOn: string
  category: AssetCategory
  liquidity: Liquidity
}

export type CashflowKind = 'income' | 'fixed' | 'variable' | 'investment'

export type ItemStatus = 'suggested' | 'confirmed'

export type ItemSource = 'manual' | 'copied' | 'template' | 'recurring'

export interface CashflowItem {
  id: string
  month: string
  name: string
  group: string
  kind: CashflowKind
  amount: Yen
  status: ItemStatus
  source: ItemSource
  scope: Scope
}

export interface RecurringItem {
  id: string
  name: string
  group: string
  kind: CashflowKind
  amount: Yen
  active: boolean
  scope: Scope
}

export type TemplateKind = 'normal' | 'extra' | 'custom'

export interface TemplateItem {
  id: string
  name: string
  group: string
  kind: CashflowKind
  amount: Yen
}

export interface Template {
  id: string
  name: string
  kind: TemplateKind
  items: TemplateItem[]
}

export type WidgetId =
  | 'assetTrend'
  | 'netWorthTrend'
  | 'allocation'
  | 'assetList'
  | 'monthlyCashflow'
  | 'yearlyCashflow'
  | 'investmentStatus'
  | 'emergencyFund'

export type WidgetSize = 'sm' | 'md' | 'lg'

export type WidgetView = 'chart' | 'table'

export type WidgetPeriod = 'month' | 'year' | 'all'

export type WidgetScope = 'all' | 'personal' | 'household'

export interface WidgetConfig {
  id: WidgetId
  visible: boolean
  order: number
  size: WidgetSize
  view: WidgetView
  period: WidgetPeriod
  scope: WidgetScope
}

export interface HistoryEvent {
  id: string
  at: string
  summary: string
}

export type ScenarioPartCategory =
  | 'income'
  | 'family'
  | 'life'
  | 'investing'
  | 'risk'
  | 'goal'
  | 'custom'

export type FlowDirection = 'income' | 'expense' | 'transfer'

export type Frequency = 'once' | 'monthly' | 'yearly'

export interface ScenarioPart {
  id: string
  name: string
  category: ScenarioPartCategory
  startMonth: string
  endMonth: string | null
  amount: Yen
  direction: FlowDirection
  frequency: Frequency
  changeRateBps: number
  enabled: boolean
  note: string
  reference: string
  referenceYear: number | null
  locked: boolean
}

export interface ScenarioAssumptions {
  expectedReturnBps: number
  inflationBps: number
}

export interface ScenarioTrack {
  savedOn: string
  reason: string
  assumptions: ScenarioAssumptions
  living: Yen
  investment: Yen
}

export interface Scenario {
  id: string
  name: string
  description?: string
  copiedFromId?: string
  archivedAt?: string
  parts: ScenarioPart[]
  original: ScenarioTrack | null
  latest: ScenarioTrack | null
  revision: ScenarioTrack | null
}

export interface AppData {
  version: 8
  onboarding?: OnboardingState | null
  dataset: Dataset
  theme: Theme
  assets: Asset[]
  snapshots: AssetSnapshot[]
  items: CashflowItem[]
  recurring: RecurringItem[]
  templates: Template[]
  dashboard: WidgetConfig[]
  scenarios: Scenario[]
  history: HistoryEvent[]
  decisions: DecisionRecord[]
  appliedParts: AppliedScenarioPart[]
  lifeEvents: LifeEvent[]
  planSnapshots: PlanSnapshot[]
  eventExecutions: EventExecution[]
}
