import { normalizeDashboard } from './dashboard.ts'
import { ACCOUNT_SYSTEMS, ASSET_CATEGORIES, CASHFLOW_KINDS, LIQUIDITIES } from './labels.ts'
import { isIsoDate, isMonth } from './months.ts'
import { isYen } from './money.ts'
import type {
  AccountSystem,
  AppData,
  Asset,
  AssetCategory,
  AssetSnapshot,
  CashflowItem,
  CashflowKind,
  Dataset,
  HistoryEvent,
  ItemSource,
  ItemStatus,
  Liquidity,
  RecurringItem,
  Scenario,
  ScenarioTrack,
  Template,
  TemplateKind,
  Theme,
} from './types.ts'

export const STORAGE_KEY = 'asset-plan.v1'

export function serialize(data: AppData): string {
  return JSON.stringify(data)
}

export function deserialize(text: string): AppData | null {
  try {
    return parseAppData(JSON.parse(text))
  } catch {
    return null
  }
}

export function parseAppData(value: unknown): AppData | null {
  if (!isRecord(value) || value.version !== 1) return null
  if (value.dataset !== 'sample' && value.dataset !== 'real') return null
  if (value.theme !== 'light' && value.theme !== 'dark') return null
  const assets = parseAssets(value.assets)
  const snapshots = parseSnapshots(value.snapshots)
  const items = parseItems(value.items)
  const recurring = parseRecurring(value.recurring)
  const templates = parseTemplates(value.templates)
  if (!assets || !snapshots || !items || !recurring || !templates) return null
  return {
    version: 1,
    dataset: value.dataset as Dataset,
    theme: value.theme as Theme,
    assets,
    snapshots,
    items,
    recurring,
    templates,
    dashboard: normalizeDashboard(value.dashboard),
    scenarios: parseScenarios(value.scenarios),
    history: parseHistory(value.history),
  }
}

function parseAssets(value: unknown): Asset[] | null {
  if (!Array.isArray(value)) return null
  const assets: Asset[] = []
  for (const item of value) {
    if (!isRecord(item)) return null
    if (typeof item.id !== 'string' || typeof item.name !== 'string') return null
    if (!isMember(item.category, ASSET_CATEGORIES)) return null
    if (!isMember(item.accountSystem, ACCOUNT_SYSTEMS)) return null
    if (!isMember(item.liquidity, LIQUIDITIES)) return null
    if (!isYen(item.balance) || !isYen(item.acquisitionCost) || !isYen(item.marketValue)) return null
    if (typeof item.updatedOn !== 'string' || !isIsoDate(item.updatedOn)) return null
    assets.push({
      id: item.id,
      name: item.name,
      category: item.category as AssetCategory,
      accountSystem: item.accountSystem as AccountSystem,
      scope: 'personal',
      institution: typeof item.institution === 'string' ? item.institution : '',
      balance: item.balance,
      acquisitionCost: item.acquisitionCost,
      marketValue: item.marketValue,
      liquidity: item.liquidity as Liquidity,
      withdrawalNote: typeof item.withdrawalNote === 'string' ? item.withdrawalNote : '',
      updatedOn: item.updatedOn,
    })
  }
  return assets
}

function parseSnapshots(value: unknown): AssetSnapshot[] | null {
  if (!Array.isArray(value)) return null
  const snapshots: AssetSnapshot[] = []
  for (const item of value) {
    if (!isRecord(item)) return null
    if (typeof item.id !== 'string' || typeof item.assetId !== 'string') return null
    if (typeof item.month !== 'string' || !isMonth(item.month)) return null
    if (!isYen(item.marketValue) || !isYen(item.balance)) return null
    if (typeof item.recordedOn !== 'string' || !isIsoDate(item.recordedOn)) return null
    if (!isMember(item.category, ASSET_CATEGORIES) || !isMember(item.liquidity, LIQUIDITIES)) return null
    snapshots.push({
      id: item.id,
      assetId: item.assetId,
      month: item.month,
      marketValue: item.marketValue,
      balance: item.balance,
      recordedOn: item.recordedOn,
      category: item.category as AssetCategory,
      liquidity: item.liquidity as Liquidity,
    })
  }
  return snapshots
}

function parseItems(value: unknown): CashflowItem[] | null {
  if (!Array.isArray(value)) return null
  const items: CashflowItem[] = []
  for (const item of value) {
    if (!isRecord(item)) return null
    if (typeof item.id !== 'string' || typeof item.name !== 'string') return null
    if (typeof item.month !== 'string' || !isMonth(item.month)) return null
    if (!isMember(item.kind, CASHFLOW_KINDS) || !isYen(item.amount)) return null
    if (item.status !== 'suggested' && item.status !== 'confirmed') return null
    if (!isSource(item.source)) return null
    items.push({
      id: item.id,
      month: item.month,
      name: item.name,
      group: typeof item.group === 'string' ? item.group : '',
      kind: item.kind as CashflowKind,
      amount: item.amount,
      status: item.status as ItemStatus,
      source: item.source,
      scope: 'personal',
    })
  }
  return items
}

function parseRecurring(value: unknown): RecurringItem[] | null {
  if (!Array.isArray(value)) return null
  const items: RecurringItem[] = []
  for (const item of value) {
    if (!isRecord(item)) return null
    if (typeof item.id !== 'string' || typeof item.name !== 'string') return null
    if (!isMember(item.kind, CASHFLOW_KINDS) || !isYen(item.amount) || typeof item.active !== 'boolean') return null
    items.push({
      id: item.id,
      name: item.name,
      group: typeof item.group === 'string' ? item.group : '',
      kind: item.kind as CashflowKind,
      amount: item.amount,
      active: item.active,
      scope: 'personal',
    })
  }
  return items
}

function parseTemplates(value: unknown): Template[] | null {
  if (!Array.isArray(value)) return null
  const templates: Template[] = []
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.name !== 'string') return null
    if (item.kind !== 'normal' && item.kind !== 'extra' && item.kind !== 'custom') return null
    if (!Array.isArray(item.items)) return null
    const lines = []
    for (const line of item.items) {
      if (!isRecord(line) || typeof line.id !== 'string' || typeof line.name !== 'string') return null
      if (!isMember(line.kind, CASHFLOW_KINDS) || !isYen(line.amount)) return null
      lines.push({
        id: line.id,
        name: line.name,
        group: typeof line.group === 'string' ? line.group : '',
        kind: line.kind as CashflowKind,
        amount: line.amount,
      })
    }
    templates.push({ id: item.id, name: item.name, kind: item.kind as TemplateKind, items: lines })
  }
  return templates
}

function parseScenarios(value: unknown): Scenario[] {
  if (!Array.isArray(value)) return []
  const scenarios: Scenario[] = []
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.name !== 'string') continue
    if (!Array.isArray(item.parts) || item.parts.length > 0) continue
    scenarios.push({
      id: item.id,
      name: item.name,
      parts: [],
      original: parseTrack(item.original),
      latest: parseTrack(item.latest),
      revision: parseTrack(item.revision),
    })
  }
  return scenarios
}

function parseTrack(value: unknown): ScenarioTrack | null {
  if (!isRecord(value) || typeof value.savedOn !== 'string' || !isIsoDate(value.savedOn)) return null
  if (typeof value.reason !== 'string' || !isRecord(value.assumptions)) return null
  const expectedReturnBps = value.assumptions.expectedReturnBps
  const inflationBps = value.assumptions.inflationBps
  if (!isBps(expectedReturnBps) || !isBps(inflationBps)) return null
  if (!isYen(value.living) || !isYen(value.investment)) return null
  return {
    savedOn: value.savedOn,
    reason: value.reason,
    assumptions: { expectedReturnBps, inflationBps },
    living: value.living,
    investment: value.investment,
  }
}

function isBps(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2000
}

function parseHistory(value: unknown): HistoryEvent[] {
  if (!Array.isArray(value)) return []
  const events: HistoryEvent[] = []
  for (const item of value) {
    if (!isRecord(item)) continue
    if (typeof item.id !== 'string' || typeof item.at !== 'string' || typeof item.summary !== 'string') continue
    events.push({ id: item.id, at: item.at, summary: item.summary })
  }
  return events
}

function isSource(value: unknown): value is ItemSource {
  return value === 'manual' || value === 'copied' || value === 'template' || value === 'recurring'
}

function isMember<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === 'string' && options.includes(value as T)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
