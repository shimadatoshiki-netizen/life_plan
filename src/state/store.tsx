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
  loadSample,
  removeAsset,
  removeItem,
  removeRecurring,
  removeTemplate,
  reorderWidget,
  saveAsset,
  saveItem,
  saveRecurring,
  saveTemplate,
  templateFromMonth,
  duplicateTemplate,
  withTheme,
  type ActionResult,
  type BulkRow,
} from '../domain/actions.ts'
import { deserialize, serialize, STORAGE_KEY } from '../domain/storage.ts'
import type { AppData, Asset, CashflowItem, CashflowKind, RecurringItem, Template, Theme, WidgetConfig, WidgetId } from '../domain/types.ts'

interface StoreApi {
  booted: boolean
  invalid: boolean
  data: AppData | null
  startSample: () => void
  startEmpty: () => void
  saveAsset: (asset: Asset, mode: 'create' | 'edit') => string | null
  removeAsset: (id: string) => string | null
  bulkUpdate: (rows: BulkRow[], updatedOn: string) => string | null
  saveItem: (item: CashflowItem) => string | null
  removeItem: (id: string) => string | null
  copyMonth: (from: string, to: string) => string | null
  copyKind: (from: string, to: string, kind: CashflowKind) => string | null
  duplicateAsset: (id: string) => string | null
  savePlanRevision: (draft: { living: number; investment: number; expectedReturnBps: number }) => string | null
  applyTemplate: (templateId: string, month: string) => string | null
  insertRecurring: (month: string) => { error: string | null; added: number }
  confirmMonth: (month: string) => string | null
  saveTemplate: (template: Template) => string | null
  duplicateTemplate: (id: string) => string | null
  removeTemplate: (id: string) => string | null
  templateFromMonth: (month: string, name: string) => string | null
  saveRecurring: (item: RecurringItem) => string | null
  removeRecurring: (id: string) => string | null
  setTheme: (theme: Theme) => void
  setWidgetVisible: (id: WidgetId, visible: boolean) => void
  setWidgetOptions: (id: WidgetId, patch: Partial<Pick<WidgetConfig, 'size' | 'view' | 'period' | 'scope'>>) => void
  moveWidget: (id: WidgetId, direction: -1 | 1) => void
  loadSample: () => void
  loadEmpty: () => void
  importJson: (text: string) => string | null
  exportJson: () => string
}

const StoreContext = createContext<StoreApi | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [booted, setBooted] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [data, setData] = useState<AppData | null>(null)
  const dataRef = useRef<AppData | null>(null)

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw == null) {
      setBooted(true)
      return
    }
    const parsed = deserialize(raw)
    if (!parsed) {
      setInvalid(true)
      setBooted(true)
      return
    }
    dataRef.current = parsed
    setData(parsed)
    applyTheme(parsed.theme)
    setBooted(true)
  }, [])

  const commit = (next: AppData) => {
    dataRef.current = next
    setData(next)
    localStorage.setItem(STORAGE_KEY, serialize(next))
    applyTheme(next.theme)
    setInvalid(false)
  }

  const run = (fn: (current: AppData) => ActionResult): string | null => {
    if (!dataRef.current) return 'データがありません'
    const result = fn(dataRef.current)
    if (!result.ok) return result.error
    commit(result.data)
    return null
  }

  const value: StoreApi = {
    booted,
    invalid,
    data,
    startSample: () => commit(loadSample(dataRef.current?.theme ?? 'light')),
    startEmpty: () => commit(loadEmpty(dataRef.current?.theme ?? 'light')),
    saveAsset: (asset, mode) => run((current) => saveAsset(current, asset, mode)),
    removeAsset: (id) => run((current) => removeAsset(current, id)),
    bulkUpdate: (rows, updatedOn) => run((current) => bulkUpdate(current, rows, updatedOn)),
    saveItem: (item) => run((current) => saveItem(current, item)),
    removeItem: (id) => run((current) => removeItem(current, id)),
    copyMonth: (from, to) => run((current) => copyMonth(current, from, to)),
    copyKind: (from, to, kind) => run((current) => copyKind(current, from, to, kind)),
    duplicateAsset: (id) => run((current) => duplicateAsset(current, id)),
    savePlanRevision: (draft) => run((current) => savePlanRevision(current, draft)),
    applyTemplate: (templateId, month) => run((current) => applyTemplate(current, templateId, month)),
    insertRecurring: (month) => {
      if (!dataRef.current) return { error: 'データがありません', added: 0 }
      const result = insertRecurring(dataRef.current, month)
      if (!result.ok) return { error: result.error, added: 0 }
      commit(result.data)
      return { error: null, added: result.added }
    },
    confirmMonth: (month) => run((current) => confirmMonth(current, month)),
    saveTemplate: (template) => run((current) => saveTemplate(current, template)),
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
    loadSample: () => commit(loadSample(dataRef.current?.theme ?? 'light')),
    loadEmpty: () => commit(loadEmpty(dataRef.current?.theme ?? 'light')),
    importJson: (text) => {
      const parsed = deserialize(text)
      if (!parsed) return '読み込めないファイルです'
      commit(acceptImport(parsed))
      return null
    },
    exportJson: () => (dataRef.current ? serialize(dataRef.current) : ''),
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
