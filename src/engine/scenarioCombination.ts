import { isMonth } from '../domain/months.ts'
import { activeParts, conflictingPart, describeConflict, effectiveChanges, forecastParts } from '../domain/scenarioParts.ts'
import { availableScenarios, editScenario } from '../domain/scenarios.ts'
import type { AppData } from '../domain/types.ts'
import { forecastScenario } from './scenarioComparison.ts'

export type Composition = Record<string, { excluded: boolean; shift: number }>

export function reviewCombination(data: AppData, scenarioId: string, composition: Composition, now = new Date()):
  { error: string } | { original: ReturnType<typeof forecastScenario>; adjusted: ReturnType<typeof forecastScenario>; token: string } {
  const scenario = availableScenarios(data).find(({ id }) => id === scenarioId)
  const originalParts = forecastParts(data, scenarioId)
  if (!scenario || !Object.keys(composition).length) return { error: '変更する部品を選択してください。' }
  if (Object.keys(composition).some((id) => !originalParts.some((part) => part.id === id))) return { error: '部品が変わりました。選択を確認してください。' }
  const changed = originalParts.flatMap((part) => {
    const adjustment = composition[part.id]
    if (adjustment?.excluded) return []
    if (!adjustment?.shift) return [part]
    return [{ ...part, scheduleShift: { months: (part.scheduleShift?.months ?? 0) + adjustment.shift, approvedAt: now.toISOString() } }]
  })
  for (const [index, part] of changed.entries()) {
    if (part.scheduleShift && (!Number.isInteger(part.scheduleShift.months) || Math.abs(part.scheduleShift.months) > 120
      || !part.changes.length || effectiveChanges(part).some(({ start, end }) => !isMonth(start) || end !== null && !isMonth(end)))) {
      return { error: '期間の変更は前後120か月以内にしてください。' }
    }
    const conflict = part.mode === 'cash' && conflictingPart(changed.slice(0, index), effectiveChanges(part))
    if (conflict) return { error: `「${part.title}」が「${conflict.title}」の${describeConflict(conflict)}と重なります。` }
  }
  const original = forecastScenario(data, scenarioId, 10, now)
  const adjusted = forecastScenario({ ...data, appliedParts: [...data.appliedParts.filter(({ scenarioId: id }) => id !== scenarioId), ...changed] }, scenarioId, 10, now)
  const token = JSON.stringify({ scenario, original, composition, executed: data.eventExecutions })
  return { original, adjusted, token }
}

export function saveCombination(data: AppData, scenarioId: string, name: string, composition: Composition, token: string, now = new Date()): { error: string } | { data: AppData; id: string } {
  const review = reviewCombination(data, scenarioId, composition, now)
  if ('error' in review) return { error: review.error }
  if (token !== review.token) return { error: '条件が変わりました。比較をやり直してください。' }
  const copy = editScenario(data, { kind: 'copy', id: scenarioId, name, description: '部品の構成・時期を検討した案' }, now)
  if ('error' in copy) return { error: copy.error }
  const nextParts = copy.data.appliedParts.map((part) => {
    const override = part.scenarioId === copy.id && part.copiedFromPartId && composition[part.copiedFromPartId]
    if (!override) return part
    if (override.excluded) return { ...part, cancelledAt: now.toISOString() }
    return { ...part, scheduleShift: { months: (part.scheduleShift?.months ?? 0) + override.shift, approvedAt: now.toISOString() } }
  })
  return { data: { ...copy.data, appliedParts: nextParts }, id: copy.id }
}

export function compositionPrompts(parts: ReturnType<typeof activeParts>): string[] {
  const insights = []
  if (parts.filter((part) => part.time).length > 1) {
    insights.push('複数の案が勤務・移動時間を変えます。同じ移動の短縮を二重に見込んでいないか確認できます。')
  }
  const flows = parts.flatMap(effectiveChanges)
  if (flows.some((change) => change.direction === 'income' && change.change !== null && change.change < 0)
    && flows.some((change) => change.direction === 'expense' && change.change !== null && change.change < 0)) {
    insights.push('収入が減る案と支出が減る案があります。適用月が異なると、一方の変化だけが先に出ます。')
  }
  if (flows.some((change) => change.operation === 'add' && change.direction === 'expense')) {
    insights.push('支出の月をずらし、資金不足の月・現金の最低額・生活上の実行条件がどう変わるか比べられます。')
  }
  return insights
}
