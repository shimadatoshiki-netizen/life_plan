import type { WidgetConfig, WidgetId } from './types.ts'

export const IMPLEMENTED_WIDGETS: WidgetId[] = [
  'assetTrend',
  'netWorthTrend',
  'allocation',
  'assetList',
  'monthlyCashflow',
  'yearlyCashflow',
  'investmentStatus',
  'emergencyFund',
]

export function defaultDashboard(): WidgetConfig[] {
  return IMPLEMENTED_WIDGETS.map((id, order) => ({
    id,
    visible: true,
    order,
    size: 'md',
    view: 'chart',
    period: id === 'yearlyCashflow' ? 'year' : id === 'assetTrend' || id === 'netWorthTrend' || id === 'allocation' ? 'all' : 'month',
    scope: 'all',
  }))
}

export function normalizeDashboard(input: unknown): WidgetConfig[] {
  const incoming = Array.isArray(input) ? input : []
  const byId = new Map<WidgetId, WidgetConfig>()
  for (const item of incoming) {
    if (!item || typeof item !== 'object') continue
    const record = item as Partial<WidgetConfig>
    if (!record.id || !IMPLEMENTED_WIDGETS.includes(record.id)) continue
    byId.set(record.id, {
      id: record.id,
      visible: record.visible !== false,
      order: typeof record.order === 'number' ? record.order : byId.size,
      size: record.size === 'sm' || record.size === 'lg' ? record.size : 'md',
      view: record.view === 'table' ? 'table' : 'chart',
      period: record.period === 'month' || record.period === 'year' ? record.period : 'all',
      scope: record.scope === 'personal' || record.scope === 'household' ? record.scope : 'all',
    })
  }
  const defaults = defaultDashboard()
  for (const widget of defaults) {
    if (!byId.has(widget.id)) byId.set(widget.id, widget)
  }
  return [...byId.values()].sort((a, b) => a.order - b.order).map((widget, order) => ({ ...widget, order }))
}

export function configureWidget(
  widgets: WidgetConfig[],
  id: WidgetId,
  patch: Partial<Pick<WidgetConfig, 'size' | 'view' | 'period' | 'scope'>>,
): WidgetConfig[] {
  return widgets.map((widget) => (widget.id === id ? { ...widget, ...patch } : widget))
}

export function moveWidget(widgets: WidgetConfig[], id: WidgetId, direction: -1 | 1): WidgetConfig[] {
  const sorted = [...widgets].sort((a, b) => a.order - b.order)
  const index = sorted.findIndex((widget) => widget.id === id)
  const next = index + direction
  if (index < 0 || next < 0 || next >= sorted.length) return widgets
  const swapped = [...sorted]
  const current = swapped[index]
  const target = swapped[next]
  if (!current || !target) return widgets
  swapped[index] = target
  swapped[next] = current
  return swapped.map((widget, order) => ({ ...widget, order }))
}

export function setWidgetVisible(widgets: WidgetConfig[], id: WidgetId, visible: boolean): WidgetConfig[] {
  return widgets.map((widget) => (widget.id === id ? { ...widget, visible } : widget))
}
