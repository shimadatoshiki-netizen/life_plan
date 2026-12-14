import type { DecisionComparison } from './decision.ts'
import { FREE_THEME } from './freeDecision.ts'
import { HOUSING_THEME } from './housing.ts'
import type { Template } from './types.ts'
import { WORK_TIME_THEME } from './workTime.ts'

export interface DecisionField {
  id: string
  label: string
  kind?: 'text' | 'number'
}

export interface DecisionTheme {
  id: string
  title: string
  topic?: string
  hope: string
  premise: string
  questions: readonly { id: string; question: string; reason: string }[]
  numbers: readonly DecisionField[]
  optionNotes?: readonly DecisionField[]
  optionGroups?: readonly { id: string; title: string; fields: readonly DecisionField[] }[]
  suggestion?: { optionId: string; title: string; reason: string }
  templateFields?: readonly string[]
  templateInputs?: (template: Template) => Record<string, string>
  validate: (inputs: Record<string, string>, options?: boolean) => string | null
  compare: (inputs: Record<string, string>, includeSuggestion: boolean) => DecisionComparison
}

export const DECISION_THEMES: readonly DecisionTheme[] = [WORK_TIME_THEME, HOUSING_THEME, FREE_THEME]

export function decisionTheme(id: string | null): DecisionTheme | undefined {
  return DECISION_THEMES.find((theme) => theme.id === id)
}
