import { createId, nowIso } from './ids.ts'
import { activeParts } from './scenarioParts.ts'
import type { AppData, Scenario } from './types.ts'

export const BASE_SCENARIO = 'base'
export const BASE_SCENARIO_NAME = '現状の基準'
export const scenarioPath = (id: string) => `#/scenario?plan=${encodeURIComponent(id)}`

export function availableScenarios(data: AppData): Scenario[] {
  return data.scenarios.filter((scenario) => !scenario.archivedAt)
}

type Details = { name: string; description: string }
export type ScenarioEdit =
  | ({ kind: 'create' } & Details)
  | ({ kind: 'copy' | 'edit'; id: string } & Details)
  | { kind: 'archive' | 'restore'; id: string }

export function editScenario(data: AppData, edit: ScenarioEdit, now = new Date()):
  { error: string } | { data: AppData; id: string } {
  const source = edit.kind === 'create' ? undefined : data.scenarios.find(({ id }) => id === edit.id)
  if (edit.kind !== 'create' && !source) return { error: '対象のシナリオが見つかりません。' }

  if (edit.kind === 'archive' || edit.kind === 'restore') {
    const current = source!
    const { archivedAt: _archivedAt, ...withoutArchive } = current
    if (Boolean(current.archivedAt) === (edit.kind === 'archive')) return { data, id: current.id }
    const next = edit.kind === 'archive' ? { ...withoutArchive, archivedAt: nowIso(now) } : withoutArchive
    return { id: next.id, data: { ...data, scenarios: data.scenarios.map((item) => item.id === next.id ? next : item) } }
  }
  if (!('name' in edit)) return { error: '名称を入力してください。' }
  const name = edit.name.trim()
  const description = edit.description.trim()
  if (!name || name.length > 80 || description.length > 600) return { error: '名称は1〜80文字、説明は600文字以内で入力してください。' }
  if (edit.kind === 'edit') {
    const next = { ...source!, name, description }
    return { id: next.id, data: { ...data, scenarios: data.scenarios.map((item) => item.id === next.id ? next : item) } }
  }
  const id = createId()
  const scenario: Scenario = {
    id, name, description, parts: [], original: null, latest: null,
    revision: source?.revision ? structuredClone(source.revision) : null,
    ...(source ? { copiedFromId: source.id } : {}),
  }
  const copies = source ? activeParts(data.appliedParts, source.id).map((part) => ({
    ...structuredClone(part), id: createId(), scenarioId: id, copiedFromPartId: part.id, copiedAt: nowIso(now),
  })) : []
  return { id, data: { ...data, scenarios: [...data.scenarios, scenario], appliedParts: [...copies, ...data.appliedParts] } }
}
