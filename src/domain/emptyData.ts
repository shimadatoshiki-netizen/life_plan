import { defaultDashboard } from './dashboard.ts'
import type { AppData } from './types.ts'

export function createEmptyData(theme: AppData['theme'] = 'light'): AppData {
  return {
    version: 8,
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
