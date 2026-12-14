import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  acceptImport,
  applyTemplate,
  bulkUpdate,
  changeWidgetOptions,
  changeWidgetVisibility,
  confirmMonth,
  copyKind,
  duplicateAsset,
  savePlanRevision,
  copyMonth,
  insertRecurring,
  loadEmpty,
  removeAsset,
  removeItem,
  removeRecurring,
  removeTemplate,
  reorderWidget,
  saveAsset,
  saveItem,
  saveRecurring,
  saveTemplate,
  setNormalTemplate,
  templateFromMonth,
  duplicateTemplate,
  withTheme,
  type ActionResult,
  type BulkRow,
} from '../domain/actions.ts'
import { deserialize, INVALID_DATA, LEGACY_BACKUP_KEY, restoreLegacyData, STORAGE_KEY, V2_BACKUP_KEY, V3_BACKUP_KEY, V4_BACKUP_KEY, V5_BACKUP_KEY, V6_BACKUP_KEY, V7_BACKUP_KEY, writeData } from '../domain/storage.ts'
import { editScenario, type ScenarioEdit } from '../domain/scenarios.ts'
import { saveCombination, type Composition } from '../engine/scenarioCombination.ts'
import { adoptPlan } from '../engine/planAdoption.ts'
import { createOnboardedData, saveStartingPoint, splitStartingAsset, type StartingPointInput } from '../domain/startingPoint.ts'
import { recordEventExecution } from '../domain/planRecords.ts'
import { createId } from '../domain/ids.ts'
import { isAge, isInterests, type OnboardingDraft, type Interest } from '../domain/onboarding.ts'
import { cancelLifeEvent, saveLifeEvent, type LifeEventInput } from '../domain/lifeEvents.ts'
import { approveEvent, type EventRequest } from '../engine/eventApproval.ts'
import { approvePart, cancelPart, type PartRequest } from '../engine/scenarioApproval.ts'
import type { DecisionRecord } from '../domain/decision.ts'
import type { AppData, Asset, CashflowItem, CashflowKind, RecurringItem, Template, Theme, WidgetConfig, WidgetId } from '../domain/types.ts'

interface StoreApi {
  booted: boolean
  invalid: boolean
  data: AppData | null
  storageNotice: string
  legacyBackup: string | null
  v2Backup: string | null
  v3Backup: string | null
  v4Backup: string | null
  v5Backup: string | null
  v6Backup: string | null
  v7Backup: string | null
  finishOnboarding: (draft: OnboardingDraft) => string | null
  saveProfile: (age: number | null, interests: Interest[]) => string | null
  splitStartingAsset: (id: string, name: string, amount: number) => string | null
  saveStartingPoint: (input: StartingPointInput) => string | null
  saveCombination: (id: string, name: string, changes: Composition, token: string) => Promise<{ id: string } | { error: string }>
  adoptPlan: (id: string, reason: string, token: string) => Promise<string | null>
  recordExecution: (request: Parameters<typeof recordEventExecution>[1]) => Promise<string | null>
  saveEvent: (input: LifeEventInput, previousId: string | null) => Promise<string | null>
  cancelEvent: (id: string) => Promise<string | null>
  approveEvent: (request: EventRequest, token: string) => Promise<string | null>
  saveDecision: (decision: DecisionRecord) => string | null
  approveScenarioPart: (request: PartRequest, token: string) => Promise<string | null>
  cancelScenarioPart: (id: string) => Promise<string | null>
  editScenario: (edit: ScenarioEdit) => { error: string } | { id: string }
  restoreLegacy: (version?: 1 | 2 | 3 | 4 | 5 | 6 | 7) => string | null
  saveAsset: (asset: Asset, mode: 'create' | 'edit') => string | null
  removeAsset: (id: string) => string | null
  bulkUpdate: (rows: BulkRow[], updatedOn: string) => string | null
  saveItem: (item: CashflowItem) => string | null
  removeItem: (id: string) => string | null
  copyMonth: (from: string, to: string) => string | null
  copyKind: (from: string, to: string, kind: CashflowKind) => string | null
  duplicateAsset: (id: string) => string | null
  savePlanRevision: (draft: { living: number; investment: number; expectedReturnBps: number }, scenarioId?: string) => string | null
  applyTemplate: (templateId: string, month: string) => string | null
  insertRecurring: (month: string) => { error: string | null; added: number }
  confirmMonth: (month: string) => string | null
  saveTemplate: (template: Template) => string | null
  setNormalTemplate: (id: string) => string | null
  duplicateTemplate: (id: string) => string | null
  removeTemplate: (id: string) => string | null
  templateFromMonth: (month: string, name: string) => string | null
  saveRecurring: (item: RecurringItem) => string | null
  removeRecurring: (id: string) => string | null
  setTheme: (theme: Theme) => void
  setWidgetVisible: (id: WidgetId, visible: boolean) => void
  setWidgetOptions: (id: WidgetId, patch: Partial<Pick<WidgetConfig, 'size' | 'view' | 'period' | 'scope'>>) => void
  moveWidget: (id: WidgetId, direction: -1 | 1) => void
  loadEmpty: () => string | null
  importJson: (text: string) => string | null
  exportJson: () => string
}

const StoreContext = createContext<StoreApi | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [booted, setBooted] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [data, setData] = useState<AppData | null>(null)
  const [storageNotice, setStorageNotice] = useState('')
  const [legacyBackup, setLegacyBackup] = useState<string | null>(null)
  const [v2Backup, setV2Backup] = useState<string | null>(null)
  const [v3Backup, setV3Backup] = useState<string | null>(null)
  const [v4Backup, setV4Backup] = useState<string | null>(null)
  const [v5Backup, setV5Backup] = useState<string | null>(null)
  const [v6Backup, setV6Backup] = useState<string | null>(null)
  const [v7Backup, setV7Backup] = useState<string | null>(null)
  const dataRef = useRef<AppData | null>(null)
  const rawRef = useRef<string | null>(null)

  useEffect(() => {
    let raw: string | null
    try {
      raw = localStorage.getItem(STORAGE_KEY)
      rawRef.current = raw
      setLegacyBackup(localStorage.getItem(LEGACY_BACKUP_KEY))
      setV2Backup(localStorage.getItem(V2_BACKUP_KEY))
      setV3Backup(localStorage.getItem(V3_BACKUP_KEY))
      setV4Backup(localStorage.getItem(V4_BACKUP_KEY))
      setV5Backup(localStorage.getItem(V5_BACKUP_KEY))
      setV6Backup(localStorage.getItem(V6_BACKUP_KEY))
      setV7Backup(localStorage.getItem(V7_BACKUP_KEY))
    } catch {
      setInvalid(true)
      setStorageNotice('ブラウザの保存領域にアクセスできません。')
      setBooted(true)
      return
    }
    if (raw === null) {
      setBooted(true)
      return
    }
    const parsed = deserialize(raw)
    if (!parsed) {
      setInvalid(true)
      setStorageNotice(INVALID_DATA)
      setBooted(true)
      return
    }
    dataRef.current = parsed
    setData(parsed)
    applyTheme(parsed.theme)
    setBooted(true)
  }, [])

  const commit = (next: AppData, imported?: string) => {
    try {
      rawRef.current = writeData(localStorage, rawRef.current, next, imported)
    } catch (error) {
      const notice = error instanceof Error && error.name === 'Error' ? error.message : '保存できませんでした。容量やブラウザの設定を確認してください。'
      setStorageNotice(notice)
      return notice
    }
    dataRef.current = next
    setData(next)
    try {
      setLegacyBackup(localStorage.getItem(LEGACY_BACKUP_KEY))
      setV2Backup(localStorage.getItem(V2_BACKUP_KEY))
      setV3Backup(localStorage.getItem(V3_BACKUP_KEY))
      setV4Backup(localStorage.getItem(V4_BACKUP_KEY))
      setV5Backup(localStorage.getItem(V5_BACKUP_KEY))
      setV6Backup(localStorage.getItem(V6_BACKUP_KEY))
      setV7Backup(localStorage.getItem(V7_BACKUP_KEY))
    } catch {
      setLegacyBackup(null)
      setV2Backup(null)
      setV3Backup(null)
      setV4Backup(null)
      setV5Backup(null)
      setV6Backup(null)
      setV7Backup(null)
    }
    applyTheme(next.theme)
    setInvalid(false)
    setStorageNotice('')
    return null
  }

  const run = (fn: (current: AppData) => ActionResult): string | null => {
    if (!dataRef.current) return 'データがありません'
    const result = fn(dataRef.current)
    if (!result.ok) return result.error
    return commit(result.data)
  }

  const updatePart = async (fn: (current: AppData) => { data: AppData } | { error: string }) => {
    const apply = () => {
      if (!dataRef.current) return '保存先がありません。'
      const result = fn(dataRef.current)
      return 'error' in result ? result.error : commit(result.data)
    }
    try {
      return navigator.locks ? await navigator.locks.request(`${STORAGE_KEY}:scenario-parts`, apply) : apply()
    } catch {
      return '変更部品を保存できませんでした。'
    }
  }

  const value: StoreApi = {
    booted,
    invalid,
    data,
    storageNotice,
    legacyBackup,
    v2Backup,
    v3Backup,
    v4Backup,
    v5Backup,
    v6Backup,
    v7Backup,
    finishOnboarding: (draft) => {
      const current = dataRef.current
      const session = current?.onboarding?.status === 'pending' ? current.onboarding.id : null
      if (draft.session !== session || (rawRef.current !== null && session === null)) {
        return '別の画面で利用を開始したか、記録が更新されました。再読み込みしてください。'
      }
      const result = createOnboardedData(draft, current?.theme)
      return 'error' in result ? result.error : commit(result.data)
    },
    saveProfile: (age, interests) => {
      const current = dataRef.current
      if (!current || !isAge(age) || !isInterests(interests)) return '年齢または関心テーマを確認してください。'
      return commit({ ...current, onboarding: { status: 'completed', age, interests } })
    },
    splitStartingAsset: (id, name, amount) => {
      if (!dataRef.current) return 'データがありません。'
      const result = splitStartingAsset(dataRef.current, id, name, amount)
      return 'error' in result ? result.error ?? '振り分けられませんでした。' : commit(result.data)
    },
    saveStartingPoint: (input) => {
      if (!dataRef.current) return 'データがありません。'
      const result = saveStartingPoint(dataRef.current, input)
      return 'error' in result ? result.error ?? '登録できませんでした。' : commit(result.data)
    },
    adoptPlan: (id, reason, token) => updatePart((current) => adoptPlan(current, id, reason, token)),
    saveCombination: async (id, name, changes, token) => {
      let savedId = ''
      const error = await updatePart((current) => {
        const result = saveCombination(current, id, name, changes, token)
        if (!('error' in result)) savedId = result.id
        return result
      })
      return error ? { error } : { id: savedId }
    },
    recordExecution: (request) => updatePart((current) => recordEventExecution(current, request)),
    saveEvent: (input, previousId) => updatePart((current) => saveLifeEvent(current, input, previousId)),
    cancelEvent: (id) => updatePart((current) => cancelLifeEvent(current, id)),
    approveEvent: (request, token) => updatePart((current) => approveEvent(current, request, token)),
    saveDecision: (decision) => {
      const current = dataRef.current
      if (!current) return '保存先がありません。'
      if (current.decisions.some(({ id }) => id === decision.id)) return null
      return commit({ ...current, decisions: [decision, ...current.decisions] })
    },
    approveScenarioPart: (request, token) => updatePart((current) => approvePart(current, request, token)),
    cancelScenarioPart: (id) => updatePart((current) => cancelPart(current, id)),
    editScenario: (edit) => {
      if (!dataRef.current) return { error: '保存先がありません。' }
      const result = editScenario(dataRef.current, edit)
      if ('error' in result) return result
      const error = commit(result.data)
      return error ? { error } : { id: result.id }
    },
    restoreLegacy: (version = 1) => {
      const backup = version === 7 ? v7Backup : version === 6 ? v6Backup : version === 5 ? v5Backup : version === 4 ? v4Backup : version === 3 ? v3Backup : version === 2 ? v2Backup : legacyBackup
      if (backup === null) return '移行前のデータがありません。'
      try {
        restoreLegacyData(localStorage, rawRef.current, backup)
      } catch (error) {
        return error instanceof Error && error.name === 'Error' ? error.message : '復元できませんでした。'
      }
      window.location.reload()
      return null
    },
    saveAsset: (asset, mode) => run((current) => saveAsset(current, asset, mode)),
    removeAsset: (id) => run((current) => removeAsset(current, id)),
    bulkUpdate: (rows, updatedOn) => run((current) => bulkUpdate(current, rows, updatedOn)),
    saveItem: (item) => run((current) => saveItem(current, item)),
    removeItem: (id) => run((current) => removeItem(current, id)),
    copyMonth: (from, to) => run((current) => copyMonth(current, from, to)),
    copyKind: (from, to, kind) => run((current) => copyKind(current, from, to, kind)),
    duplicateAsset: (id) => run((current) => duplicateAsset(current, id)),
    savePlanRevision: (draft, scenarioId) => run((current) => savePlanRevision(current, draft, scenarioId)),
    applyTemplate: (templateId, month) => run((current) => applyTemplate(current, templateId, month)),
    insertRecurring: (month) => {
      if (!dataRef.current) return { error: 'データがありません', added: 0 }
      const result = insertRecurring(dataRef.current, month)
      if (!result.ok) return { error: result.error, added: 0 }
      const error = commit(result.data)
      return { error, added: error ? 0 : result.added }
    },
    confirmMonth: (month) => run((current) => confirmMonth(current, month)),
    saveTemplate: (template) => run((current) => saveTemplate(current, template)),
    setNormalTemplate: (id) => run((current) => setNormalTemplate(current, id)),
    duplicateTemplate: (id) => run((current) => duplicateTemplate(current, id)),
    removeTemplate: (id) => run((current) => removeTemplate(current, id)),
    templateFromMonth: (month, name) => run((current) => templateFromMonth(current, month, name)),
    saveRecurring: (item) => run((current) => saveRecurring(current, item)),
    removeRecurring: (id) => run((current) => removeRecurring(current, id)),
    setTheme: (theme) => {
      if (!dataRef.current) return
      commit(withTheme(dataRef.current, theme))
    },
    setWidgetVisible: (id, visible) => {
      if (!dataRef.current) return
      commit(changeWidgetVisibility(dataRef.current, id, visible))
    },
    setWidgetOptions: (id, patch) => {
      if (!dataRef.current) return
      commit(changeWidgetOptions(dataRef.current, id, patch))
    },
    moveWidget: (id, direction) => {
      if (!dataRef.current) return
      commit(reorderWidget(dataRef.current, id, direction))
    },
    loadEmpty: () => commit({ ...loadEmpty(dataRef.current?.theme ?? 'light'), onboarding: { status: 'pending', id: createId() } }),
    importJson: (text) => {
      const parsed = deserialize(text)
      if (!parsed) return INVALID_DATA
      const restored = parsed.onboarding?.status === 'pending' ? { ...parsed, onboarding: null } : parsed
      return commit(acceptImport(restored), text)
    },
    exportJson: () => rawRef.current ?? '',
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreApi {
  const store = useContext(StoreContext)
  if (!store) throw new Error('ストアがありません')
  return store
}

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#121411' : '#f3f0e8')
}
