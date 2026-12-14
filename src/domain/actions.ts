import { configureWidget, moveWidget, normalizeDashboard, setWidgetVisible } from './dashboard.ts'
import { createId, nowIso } from './ids.ts'
import { CASHFLOW_KINDS, KIND_LABEL } from './labels.ts'
import { isReturnBps, PLAN_SCENARIO_ID } from '../engine/plan.ts'
import { isIsoDate, isMonth, monthOf, todayIso } from './months.ts'
import { isYen } from './money.ts'
import { createEmptyData, createSampleData } from './sample.ts'
import type {
  AppData,
  Asset,
  AssetSnapshot,
  CashflowItem,
  CashflowKind,
  HistoryEvent,
  RecurringItem,
  Scenario,
  ScenarioTrack,
  Template,
  Theme,
  WidgetConfig,
  WidgetId,
} from './types.ts'

export type ActionResult = { ok: true; data: AppData; added: number } | { ok: false; error: string }

function succeed(data: AppData, added = 0): ActionResult {
  return { ok: true, data, added }
}

function fail(error: string): ActionResult {
  return { ok: false, error }
}

function withHistory(data: AppData, summary: string): AppData {
  const event: HistoryEvent = { id: createId(), at: nowIso(), summary }
  return { ...data, history: [event, ...data.history].slice(0, 200) }
}

function upsertSnapshot(snapshots: AssetSnapshot[], asset: Asset): AssetSnapshot[] {
  const month = monthOf(asset.updatedOn)
  const rest = snapshots.filter((snapshot) => !(snapshot.assetId === asset.id && snapshot.month === month))
  const next: AssetSnapshot = {
    id: createId(),
    assetId: asset.id,
    month,
    marketValue: asset.marketValue,
    balance: asset.balance,
    recordedOn: asset.updatedOn,
    category: asset.category,
    liquidity: asset.liquidity,
  }
  return [...rest, next]
}

function cleanAsset(draft: Asset): Asset | string {
  const name = draft.name.trim()
  if (!name) return '名前を入力してください'
  if (!isYen(draft.balance) || !isYen(draft.acquisitionCost) || !isYen(draft.marketValue)) {
    return '金額は0以上の整数にしてください'
  }
  if (!isIsoDate(draft.updatedOn)) return '更新日が正しくありません'
  return {
    ...draft,
    name,
    scope: 'personal',
    institution: draft.institution.trim(),
    withdrawalNote: draft.withdrawalNote.trim(),
  }
}

export function saveAsset(data: AppData, draft: Asset, mode: 'create' | 'edit'): ActionResult {
  const asset = cleanAsset(draft)
  if (typeof asset === 'string') return fail(asset)
  if (mode === 'create') {
    if (data.assets.some((item) => item.id === asset.id)) return fail('同じ資産が既にあります')
    const next: AppData = {
      ...data,
      assets: [...data.assets, asset],
      snapshots: upsertSnapshot(data.snapshots, asset),
    }
    return succeed(withHistory(next, `資産「${asset.name}」を追加しました`))
  }
  if (!data.assets.some((item) => item.id === asset.id)) return fail('資産が見つかりません')
  const aligned = data.snapshots.map((snapshot) =>
    snapshot.assetId === asset.id
      ? { ...snapshot, category: asset.category, liquidity: asset.liquidity }
      : snapshot,
  )
  const next: AppData = {
    ...data,
    assets: data.assets.map((item) => (item.id === asset.id ? asset : item)),
    snapshots: upsertSnapshot(aligned, asset),
  }
  return succeed(withHistory(next, `資産「${asset.name}」を更新しました`))
}

function copiedAssetName(name: string, taken: Set<string>): string {
  const base = `${name}のコピー`
  if (!taken.has(base)) return base
  let index = 2
  while (taken.has(`${base}${index}`)) index += 1
  return `${base}${index}`
}

export function duplicateAsset(data: AppData, id: string): ActionResult {
  const asset = data.assets.find((item) => item.id === id)
  if (!asset) return fail('資産が見つかりません')
  const name = copiedAssetName(asset.name, new Set(data.assets.map((item) => item.name)))
  const copy: Asset = { ...asset, id: createId(), name }
  const next: AppData = {
    ...data,
    assets: [...data.assets, copy],
    snapshots: upsertSnapshot(data.snapshots, copy),
  }
  return succeed(withHistory(next, `資産「${asset.name}」を「${name}」としてコピーしました`))
}

export function removeAsset(data: AppData, id: string): ActionResult {
  const asset = data.assets.find((item) => item.id === id)
  if (!asset) return fail('資産が見つかりません')
  const next: AppData = {
    ...data,
    assets: data.assets.filter((item) => item.id !== id),
    snapshots: data.snapshots.filter((snapshot) => snapshot.assetId !== id),
  }
  return succeed(withHistory(next, `資産「${asset.name}」を削除しました`))
}

export interface BulkRow {
  id: string
  marketValue: number
  balance: number
}

export function bulkUpdate(data: AppData, rows: BulkRow[], updatedOn: string): ActionResult {
  if (!isIsoDate(updatedOn)) return fail('更新日が正しくありません')
  if (rows.length === 0) return fail('更新する資産がありません')
  for (const row of rows) {
    if (!isYen(row.marketValue) || !isYen(row.balance)) return fail('金額は0以上の整数にしてください')
    if (!data.assets.some((asset) => asset.id === row.id)) return fail('資産が見つかりません')
  }
  let assets = data.assets
  let snapshots = data.snapshots
  for (const row of rows) {
    const current = assets.find((asset) => asset.id === row.id)
    if (!current) return fail('資産が見つかりません')
    const asset: Asset = { ...current, marketValue: row.marketValue, balance: row.balance, updatedOn }
    assets = assets.map((item) => (item.id === asset.id ? asset : item))
    snapshots = snapshots.map((snapshot) =>
      snapshot.assetId === asset.id ? { ...snapshot, category: asset.category, liquidity: asset.liquidity } : snapshot,
    )
    snapshots = upsertSnapshot(snapshots, asset)
  }
  return succeed(withHistory({ ...data, assets, snapshots }, '資産の評価額を一括更新しました'))
}

export function saveItem(data: AppData, item: CashflowItem): ActionResult {
  const name = item.name.trim()
  if (!name) return fail('名前を入力してください')
  if (!isMonth(item.month)) return fail('月が正しくありません')
  if (!isYen(item.amount)) return fail('金額は0以上の整数にしてください')
  if (!CASHFLOW_KINDS.includes(item.kind)) return fail('区分が正しくありません')
  const nextItem: CashflowItem = { ...item, name, group: item.group.trim(), scope: 'personal' }
  const exists = data.items.some((current) => current.id === item.id)
  const items = exists
    ? data.items.map((current) => (current.id === item.id ? nextItem : current))
    : [...data.items, nextItem]
  return succeed({ ...data, items })
}

export function removeItem(data: AppData, id: string): ActionResult {
  if (!data.items.some((item) => item.id === id)) return fail('明細が見つかりません')
  return succeed({ ...data, items: data.items.filter((item) => item.id !== id) })
}

export function copyMonth(data: AppData, from: string, to: string): ActionResult {
  if (!isMonth(from) || !isMonth(to)) return fail('月が正しくありません')
  if (from === to) return fail('同じ月にはコピーできません')
  const source = data.items.filter((item) => item.month === from)
  if (source.length === 0) return fail('コピー元の月に明細がありません')
  if (data.items.some((item) => item.month === to)) return fail('この月には既に明細があるため、コピーしませんでした')
  const clones: CashflowItem[] = source.map((item) => ({
    ...item,
    id: createId(),
    month: to,
    status: 'suggested',
    source: 'copied',
  }))
  return succeed(
    withHistory({ ...data, items: [...data.items, ...clones] }, `${from} の明細を ${to} へ候補としてコピーしました`),
  )
}

export function copyKind(data: AppData, from: string, to: string, kind: CashflowKind): ActionResult {
  if (!isMonth(from) || !isMonth(to)) return fail('月が正しくありません')
  if (!CASHFLOW_KINDS.includes(kind)) return fail('区分が正しくありません')
  if (from === to) return fail('同じ月にはコピーできません')
  const source = data.items.filter((item) => item.month === from && item.kind === kind)
  if (source.length === 0) return fail('コピーする明細がありません')
  if (data.items.some((item) => item.month === to && item.kind === kind)) {
    return fail('コピー先には同じ区分の明細があるため、コピーしませんでした')
  }
  const clones: CashflowItem[] = source.map((item) => ({
    ...item,
    id: createId(),
    month: to,
    status: 'suggested',
    source: 'copied',
  }))
  return succeed(
    withHistory({ ...data, items: [...data.items, ...clones] }, `${from} の${KIND_LABEL[kind]}を ${to} へ候補としてコピーしました`),
  )
}

export function applyTemplate(data: AppData, templateId: string, month: string): ActionResult {
  if (!isMonth(month)) return fail('月が正しくありません')
  const template = data.templates.find((item) => item.id === templateId)
  if (!template) return fail('テンプレートが見つかりません')
  if (template.items.length === 0) return fail('テンプレートに明細がありません')
  if (data.items.some((item) => item.month === month)) {
    return fail('この月には既に明細があるため、テンプレートを適用しませんでした')
  }
  const clones: CashflowItem[] = template.items.map((item) => ({
    id: createId(),
    month,
    name: item.name,
    group: item.group,
    kind: item.kind,
    amount: item.amount,
    status: 'suggested',
    source: 'template',
    scope: 'personal',
  }))
  return succeed(
    withHistory({ ...data, items: [...data.items, ...clones] }, `テンプレート「${template.name}」を ${month} に適用しました`),
  )
}

export function insertRecurring(data: AppData, month: string): ActionResult {
  if (!isMonth(month)) return fail('月が正しくありません')
  const active = data.recurring.filter((item) => item.active)
  if (active.length === 0) return fail('有効な定期項目がありません')
  const existing = new Set(data.items.filter((item) => item.month === month).map((item) => item.name))
  const adding = active.filter((item) => !existing.has(item.name))
  if (adding.length === 0) return succeed(data, 0)
  const clones: CashflowItem[] = adding.map((item) => ({
    id: createId(),
    month,
    name: item.name,
    group: item.group,
    kind: item.kind,
    amount: item.amount,
    status: 'suggested',
    source: 'recurring',
    scope: 'personal',
  }))
  return succeed(
    withHistory({ ...data, items: [...data.items, ...clones] }, `${month} に定期項目の候補を ${adding.length} 件入れました`),
    adding.length,
  )
}

export function confirmMonth(data: AppData, month: string): ActionResult {
  if (!isMonth(month)) return fail('月が正しくありません')
  const monthItems = data.items.filter((item) => item.month === month)
  if (monthItems.length === 0) return fail('この月に明細がありません')
  if (!monthItems.some((item) => item.status === 'suggested')) return fail('確認待ちの候補はありません')
  const items = data.items.map((item) => (item.month === month ? { ...item, status: 'confirmed' as const } : item))
  return succeed(withHistory({ ...data, items }, `${month} の候補を確認済みにしました`))
}

export function saveTemplate(data: AppData, template: Template): ActionResult {
  const name = template.name.trim()
  if (!name) return fail('テンプレート名を入力してください')
  if (template.items.length === 0) return fail('明細を1件以上入れてください')
  for (const item of template.items) {
    if (!item.name.trim()) return fail('明細の名前を入力してください')
    if (!isYen(item.amount)) return fail('金額は0以上の整数にしてください')
  }
  const next: Template = {
    ...template,
    name,
    items: template.items.map((item) => ({ ...item, name: item.name.trim(), group: item.group.trim() })),
  }
  const exists = data.templates.some((item) => item.id === template.id)
  const templates = exists
    ? data.templates.map((item) => (item.id === next.id ? next : item))
    : [...data.templates, next]
  return succeed({ ...data, templates })
}

export function setNormalTemplate(data: AppData, id: string): ActionResult {
  if (!data.templates.some((item) => item.id === id)) return fail('テンプレートが見つかりません')
  const templates = data.templates.map((template): Template => template.id === id
    ? { ...template, kind: 'normal' } : template.kind === 'normal' ? { ...template, kind: 'custom' } : template)
  return succeed({ ...data, templates })
}

export function duplicateTemplate(data: AppData, id: string): ActionResult {
  const template = data.templates.find((item) => item.id === id)
  if (!template) return fail('テンプレートが見つかりません')
  const copy: Template = {
    ...template,
    id: createId(),
    name: `${template.name}のコピー`,
    items: template.items.map((item) => ({ ...item, id: createId() })),
  }
  return succeed({ ...data, templates: [...data.templates, copy] })
}

export function removeTemplate(data: AppData, id: string): ActionResult {
  if (!data.templates.some((item) => item.id === id)) return fail('テンプレートが見つかりません')
  return succeed({ ...data, templates: data.templates.filter((item) => item.id !== id) })
}

export function templateFromMonth(data: AppData, month: string, name: string): ActionResult {
  const trimmed = name.trim()
  if (!trimmed) return fail('テンプレート名を入力してください')
  if (!isMonth(month)) return fail('月が正しくありません')
  const source = data.items.filter((item) => item.month === month)
  if (source.length === 0) return fail('この月に明細がありません')
  const template: Template = {
    id: createId(),
    name: trimmed,
    kind: 'custom',
    items: source.map((item) => ({ id: createId(), name: item.name, group: item.group, kind: item.kind, amount: item.amount })),
  }
  return succeed({ ...data, templates: [...data.templates, template] })
}

export function saveRecurring(data: AppData, item: RecurringItem): ActionResult {
  const name = item.name.trim()
  if (!name) return fail('名前を入力してください')
  if (!isYen(item.amount)) return fail('金額は0以上の整数にしてください')
  const next: RecurringItem = { ...item, name, group: item.group.trim(), scope: 'personal' }
  const exists = data.recurring.some((current) => current.id === item.id)
  const recurring = exists
    ? data.recurring.map((current) => (current.id === next.id ? next : current))
    : [...data.recurring, next]
  return succeed({ ...data, recurring })
}

export function removeRecurring(data: AppData, id: string): ActionResult {
  if (!data.recurring.some((item) => item.id === id)) return fail('定期項目が見つかりません')
  return succeed({ ...data, recurring: data.recurring.filter((item) => item.id !== id) })
}

export function savePlanRevision(
  data: AppData,
  draft: { living: number; investment: number; expectedReturnBps: number },
  scenarioId: string = PLAN_SCENARIO_ID,
): ActionResult {
  if (!isYen(draft.living) || !isYen(draft.investment)) return fail('金額は0以上の整数にしてください')
  if (!isReturnBps(draft.expectedReturnBps)) return fail('利回りは0%から20%にしてください')
  const track: ScenarioTrack = {
    savedOn: todayIso(),
    reason: 'スライダーの修正案',
    assumptions: { expectedReturnBps: draft.expectedReturnBps, inflationBps: 0 },
    living: draft.living,
    investment: draft.investment,
  }
  const current = data.scenarios.find((scenario) => scenario.id === scenarioId)
  if (current?.archivedAt || (!current && scenarioId !== PLAN_SCENARIO_ID)) return fail('編集できるシナリオが見つかりません。')
  const next: Scenario = current
    ? { ...current, revision: track }
    : { id: PLAN_SCENARIO_ID, name: 'いまのプラン', parts: [], original: null, latest: null, revision: track }
  const scenarios = current
    ? data.scenarios.map((scenario) => (scenario.id === scenarioId ? next : scenario))
    : [...data.scenarios, next]
  const percent = (draft.expectedReturnBps / 100).toFixed(1)
  return succeed(
    withHistory(
      { ...data, scenarios },
      `修正案を残しました。利回り 年${percent}%、生活費 ${draft.living.toLocaleString('ja-JP')}円、積立 ${draft.investment.toLocaleString('ja-JP')}円`,
    ),
  )
}

export function changeWidgetVisibility(data: AppData, id: WidgetId, visible: boolean): AppData {
  return { ...data, dashboard: setWidgetVisible(data.dashboard, id, visible) }
}

export function reorderWidget(data: AppData, id: WidgetId, direction: -1 | 1): AppData {
  return { ...data, dashboard: moveWidget(data.dashboard, id, direction) }
}

export function changeWidgetOptions(
  data: AppData,
  id: WidgetId,
  patch: Partial<Pick<WidgetConfig, 'size' | 'view' | 'period' | 'scope'>>,
): AppData {
  return { ...data, dashboard: configureWidget(data.dashboard, id, patch) }
}

export function withTheme(data: AppData, theme: Theme): AppData {
  return { ...data, theme }
}

export function loadSample(theme: Theme): AppData {
  const sample = createSampleData()
  return withHistory({ ...sample, theme }, 'サンプルデータに置き換えました')
}

export function loadEmpty(theme: Theme): AppData {
  return withHistory(createEmptyData(theme), '空の実データに置き換えました')
}

export function acceptImport(incoming: AppData): AppData {
  return withHistory({ ...incoming, dashboard: normalizeDashboard(incoming.dashboard) }, 'JSON を読み込みました')
}
