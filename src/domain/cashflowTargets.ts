import type { Template } from './types.ts'

export type CashDirection = 'income' | 'expense'

export interface CashflowTargetRef {
  templateId: string
  itemId: string
}

export interface CashflowTarget extends CashflowTargetRef {
  name: string
  group: string
  direction: CashDirection
  amount: number
}

export function normalTemplate(templates: Template[]) {
  return templates.find(({ kind }) => kind === 'normal')
}

export function cashflowTargets(templates: Template[]): CashflowTarget[] {
  const template = normalTemplate(templates)
  if (!template || templates.filter(({ id }) => id === template.id).length !== 1) return []
  return template.items.flatMap((item): CashflowTarget[] => {
    if (item.kind === 'investment' || template.items.filter(({ id }) => id === item.id).length !== 1) return []
    return [{ templateId: template.id, itemId: item.id, name: item.name, group: item.group,
      direction: item.kind === 'income' ? 'income' : 'expense', amount: item.amount }]
  })
}

export function sameCashflowTarget(left: CashflowTargetRef, right: CashflowTargetRef): boolean {
  return left.templateId === right.templateId && left.itemId === right.itemId
}

export function isCashflowTargetRef(value: unknown): value is CashflowTargetRef {
  return !!value && typeof value === 'object' && 'templateId' in value && 'itemId' in value
    && typeof value.templateId === 'string' && value.templateId.length > 0
    && typeof value.itemId === 'string' && value.itemId.length > 0
}
