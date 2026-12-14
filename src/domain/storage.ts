import { normalizeDashboard } from './dashboard.ts'
import { parseDecisions } from './decision.ts'
import { parseEventExecutions, parsePlanSnapshots } from './planRecords.ts'
import { isOnboardingState } from './onboarding.ts'
import { parseLifeEvents } from './lifeEvents.ts'
import { parseAppliedParts } from './scenarioParts.ts'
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
export const LEGACY_BACKUP_KEY = 'asset-plan.pre-v2'
export const V2_BACKUP_KEY = 'asset-plan.pre-v3'
export const V3_BACKUP_KEY = 'asset-plan.pre-v4'
export const V4_BACKUP_KEY = 'asset-plan.pre-v5'
export const V5_BACKUP_KEY = 'asset-plan.pre-v6'
export const V6_BACKUP_KEY = 'asset-plan.pre-v7'
export const V7_BACKUP_KEY = 'asset-plan.pre-v8'
const RECOVERY_BACKUP_KEY = 'asset-plan.unreadable'
export const INVALID_DATA = '対応していない形式、または読み取れない項目があります。元のデータは保持しています。'

type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>

export function writeData(storage: StorageAccess, expected: string | null, next: AppData, imported?: string): string {
  const raw = serialize(next)
  if (!deserialize(raw)) throw new Error('保存するデータを検証できませんでした。')
  if (storage.getItem(STORAGE_KEY) !== expected) throw new Error('別の画面でデータが更新されました。再読み込みしてください。')
  const readable = expected !== null && deserialize(expected) !== null
  if (expected !== null && !readable) {
    const previous = storage.getItem(RECOVERY_BACKUP_KEY)
    if (previous !== null && previous !== expected) throw new Error('退避済みの原文があります。現在のデータは変更していません。')
    if (previous === null) storage.setItem(RECOVERY_BACKUP_KEY, expected)
  }
  for (const [version, key] of [[1, LEGACY_BACKUP_KEY], [2, V2_BACKUP_KEY], [3, V3_BACKUP_KEY], [4, V4_BACKUP_KEY], [5, V5_BACKUP_KEY], [6, V6_BACKUP_KEY], [7, V7_BACKUP_KEY]] as const) {
    const legacy = readable && rawVersion(expected) === version ? expected
      : imported && rawVersion(imported) === version && deserialize(imported) ? imported : null
    if (legacy !== null && storage.getItem(key) === null) storage.setItem(key, legacy)
  }
  storage.setItem(STORAGE_KEY, raw)
  return raw
}

export function restoreLegacyData(storage: StorageAccess, expected: string | null, backup: string): void {
  const version = rawVersion(backup)
  if ((version !== 1 && version !== 2 && version !== 3 && version !== 4 && version !== 5 && version !== 6 && version !== 7) || !deserialize(backup)) throw new Error('復元用の旧データを検証できませんでした。')
  if (storage.getItem(STORAGE_KEY) !== expected) throw new Error('別の画面でデータが更新されました。再読み込みしてください。')
  storage.setItem(STORAGE_KEY, backup)
}

function rawVersion(raw: string): unknown {
  try {
    const value: unknown = JSON.parse(raw)
    return isRecord(value) ? value.version : null
  } catch {
    return null
  }
}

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
  if (!isRecord(value) || (value.version !== 1 && value.version !== 2 && value.version !== 3 && value.version !== 4 && value.version !== 5 && value.version !== 6 && value.version !== 7 && value.version !== 8)) return null
  if (value.dataset !== 'sample' && value.dataset !== 'real') return null
  if (value.theme !== 'light' && value.theme !== 'dark') return null
  const assets = parseAssets(value.assets)
  const snapshots = parseSnapshots(value.snapshots)
  const items = parseItems(value.items)
  const recurring = parseRecurring(value.recurring)
  const templates = parseTemplates(value.templates)
  const decisions = value.version === 1 ? [] : parseDecisions(value.decisions)
  if (!assets || !snapshots || !items || !recurring || !templates || !decisions) return null
  const scenarios = parseScenarios(value.scenarios)
  if (new Set(scenarios.map(({ id }) => id)).size !== scenarios.length) return null
  for (const scenario of scenarios) {
    const seen = new Set([scenario.id])
    let from = scenario.copiedFromId
    while (from !== undefined) {
      const source = scenarios.find(({ id }) => id === from)
      if (!source || seen.has(from)) return null
      seen.add(from)
      from = source.copiedFromId
    }
  }
  const lifeEvents = value.version >= 5 ? parseLifeEvents(value.lifeEvents) : []
  if (!lifeEvents || (value.version < 5 && Object.hasOwn(value, 'lifeEvents'))
    || (value.version < 6 && lifeEvents.some(({ kind }) => kind === 'monthly-cashflow'))
    || (value.version < 7 && lifeEvents.some(({ kind }) => kind === 'one-time-income'))) return null
  const appliedParts = value.version >= 3 ? parseAppliedParts(value.appliedParts, scenarios, decisions, lifeEvents) : []
  if (!appliedParts || (value.version < 7 && appliedParts.some(({ scheduleShift }) => scheduleShift !== undefined))) return null
  const data: AppData = {
    version: 8,
    dataset: value.dataset as Dataset,
    theme: value.theme as Theme,
    assets,
    snapshots,
    items,
    recurring,
    templates,
    dashboard: normalizeDashboard(value.dashboard),
    scenarios,
    history: parseHistory(value.history),
    decisions,
    appliedParts,
    lifeEvents,
    planSnapshots: [],
    eventExecutions: [],
  }
  if (value.version >= 7) {
    const plans = parsePlanSnapshots(value.planSnapshots, data)
    const executions = parseEventExecutions(value.eventExecutions, data)
    if (!plans || !executions) return null
    data.planSnapshots = plans
    data.eventExecutions = executions
  } else if (Object.hasOwn(value, 'planSnapshots') || Object.hasOwn(value, 'eventExecutions')) return null
  if (Object.hasOwn(value, 'onboarding')) {
    if (value.version !== 8 || !isOnboardingState(value.onboarding)) return null
    if (value.onboarding?.status === 'pending' && (data.dataset !== 'real' || [
      assets, snapshots, items, recurring, templates, scenarios, decisions, lifeEvents, appliedParts, data.planSnapshots, data.eventExecutions,
    ].some((records) => records.length > 0))) return null
    data.onboarding = value.onboarding
  }
  const { dashboard, ...input } = value
  const { dashboard: normalized, ...output } = data
  if (!preservesInput(input, { ...output, version: value.version })) return null
  if (dashboard !== undefined) {
    if (!Array.isArray(dashboard)) return null
    const ids = new Set<string>()
    for (const widget of dashboard) {
      if (!isRecord(widget) || typeof widget.id !== 'string' || ids.has(widget.id)) return null
      ids.add(widget.id)
      if (!preservesInput(widget, normalized.find((item) => item.id === widget.id))) return null
    }
  }
  return data
}

// Known legacy defaults may add fields. Reject input that would lose or change a supplied field.
function preservesInput(input: unknown, output: unknown): boolean {
  if (Array.isArray(input)) {
    return Array.isArray(output) && input.length === output.length
      && input.every((item, index) => preservesInput(item, output[index]))
  }
  if (isRecord(input)) {
    return isRecord(output) && Object.entries(input).every(([key, value]) =>
      Object.hasOwn(output, key) && preservesInput(value, output[key]))
  }
  return input === output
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
      ...(typeof item.description === 'string' ? { description: item.description } : {}),
      ...(typeof item.copiedFromId === 'string' ? { copiedFromId: item.copiedFromId } : {}),
      ...(typeof item.archivedAt === 'string' && Number.isFinite(Date.parse(item.archivedAt)) ? { archivedAt: item.archivedAt } : {}),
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
