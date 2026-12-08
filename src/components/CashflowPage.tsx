import { useState } from 'react'
import { itemsInMonth, summarizeMonth, summarizeYear, sumField, sumRemainders } from '../domain/cashflow.ts'
import { createId } from '../domain/ids.ts'
import { CASHFLOW_KINDS, KIND_LABEL, TEMPLATE_KIND_LABEL } from '../domain/labels.ts'
import { parseYen } from '../domain/money.ts'
import { currentMonth, latestMonth, shiftMonth, yearOf } from '../domain/months.ts'
import type { CashflowItem, CashflowKind, RecurringItem } from '../domain/types.ts'
import { useStore } from '../state/store.tsx'
import { YearTable } from './Charts.tsx'
import { CashflowBar } from './CashflowBar.tsx'
import { Button, Card, Field, Money, Notice } from './ui.tsx'

export function CashflowPage() {
  const store = useStore()
  const data = store.data
  const [month, setMonth] = useState(() => latestMonth(data?.items.map((item) => item.month) ?? [], currentMonth()))
  const [notice, setNotice] = useState('')
  const [templateId, setTemplateId] = useState(data?.templates[0]?.id ?? '')
  const [templateName, setTemplateName] = useState('')
  const [draft, setDraft] = useState({ name: '', kind: 'variable' as CashflowKind, amount: '' })
  const [recurringDraft, setRecurringDraft] = useState({ name: '', kind: 'fixed' as CashflowKind, amount: '' })
  if (!data) return null
  const monthItems = itemsInMonth(data.items, month)
  const summary = summarizeMonth(data.items, month)
  const yearRows = summarizeYear(data.items, yearOf(month))
  const suggested = monthItems.filter((item) => item.status === 'suggested').length

  const report = (error: string | null, success: string) => setNotice(error ?? success)

  return (
    <div className="grid gap-3">
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Field label="月">
            <input className="field" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button onClick={() => setMonth(shiftMonth(month, -1))}>前の月</Button>
            <Button onClick={() => setMonth(shiftMonth(month, 1))}>次の月</Button>
          </div>
        </div>
        <p className="mt-3 text-sm muted">候補 {suggested} 件 / 確認済み {monthItems.length - suggested} 件</p>
      </Card>
      {notice ? <Notice>{notice}</Notice> : null}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Card><p className="text-xs muted">手取り</p><p className="num text-xl font-semibold"><Money value={summary.income} /></p></Card>
        <Card><p className="text-xs muted">生活費</p><p className="num text-xl font-semibold"><Money value={summary.living} /></p></Card>
        <Card><p className="text-xs muted">投資・積立</p><p className="num text-xl font-semibold"><Money value={summary.investment} /></p></Card>
        <Card><p className="text-xs muted">資産形成余力</p><p className="num text-xl font-semibold"><Money value={summary.formationCapacity} signed /></p><p className="text-xs muted">手取り − 生活費</p></Card>
        <Card><p className="text-xs muted">現金収支</p><p className="num text-xl font-semibold"><Money value={summary.cashRemainder} signed /></p><p className="text-xs muted">投資・積立のあと</p></Card>
        <Card><p className="text-xs muted">不足</p><p className="num text-xl font-semibold"><Money value={summary.shortfall > 0 ? -summary.shortfall : 0} signed /></p></Card>
      </div>
      <Card title={`${month} の収支`}>
        <CashflowBar summary={summary} />
        <p className="mt-3 text-sm muted">投資・積立は生活費に含めず、現金から投資資産への移動として扱います。</p>
      </Card>
      <Card title="入力を減らす">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => report(store.copyMonth(shiftMonth(month, -1), month), `${shiftMonth(month, -1)} を候補としてコピーしました`)}>前月をコピー</Button>
          <Button onClick={() => {
            const result = store.insertRecurring(month)
            if (result.error) setNotice(result.error)
            else if (result.added === 0) setNotice('新しく足す候補はありませんでした')
            else setNotice(`定期項目の候補を ${result.added} 件入れました`)
          }}>定期候補を入れる</Button>
          <Button disabled={suggested === 0} onClick={() => report(store.confirmMonth(month), 'この月の候補を確認済みにしました')}>候補を確認済みにする</Button>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="テンプレート">
            <select className="select" value={templateId} onChange={(event) => setTemplateId(event.target.value)}>
              {data.templates.length === 0 ? <option value="">テンプレートがありません</option> : null}
              {data.templates.map((template) => (
                <option key={template.id} value={template.id}>{template.name}</option>
              ))}
            </select>
          </Field>
          <Button disabled={!templateId} onClick={() => report(store.applyTemplate(templateId, month), 'テンプレートを候補として適用しました')}>この月に適用</Button>
        </div>
        <p className="mt-2 text-xs muted">明細が1件でもある月には、コピーもテンプレート適用もしません。</p>
      </Card>
      {CASHFLOW_KINDS.map((kind) => (
        <Card key={kind} title={KIND_LABEL[kind]}>
          <ItemList items={monthItems.filter((item) => item.kind === kind)} onNotice={setNotice} />
        </Card>
      ))}
      <Card title="明細を追加">
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="名前"><input className="field" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></Field>
          <Field label="区分">
            <select className="select" value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as CashflowKind })}>
              {CASHFLOW_KINDS.map((kind) => <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}
            </select>
          </Field>
          <Field label="金額"><input className="field" inputMode="numeric" value={draft.amount} onChange={(event) => setDraft({ ...draft, amount: event.target.value })} /></Field>
          <div className="self-end">
            <Button tone="primary" onClick={() => {
              const amount = parseYen(draft.amount)
              if (amount == null) {
                setNotice('金額は0以上の整数にしてください')
                return
              }
              const item: CashflowItem = {
                id: createId(),
                month,
                name: draft.name,
                kind: draft.kind,
                amount,
                status: 'confirmed',
                source: 'manual',
                scope: 'personal',
              }
              const error = store.saveItem(item)
              setNotice(error ?? '明細を追加しました')
              if (!error) setDraft({ name: '', kind: draft.kind, amount: '' })
            }}>追加</Button>
          </div>
        </div>
        <p className="mt-2 text-xs muted">手入力は確認済みになります。コピー、テンプレート、定期候補は確認するまで候補のままです。</p>
      </Card>
      <Card title={`${yearOf(month)} 年の推移`}>
        <YearTable
          rows={yearRows}
          income={sumField(yearRows, 'income')}
          living={sumField(yearRows, 'living')}
          investment={sumField(yearRows, 'investment')}
          remainder={sumRemainders(yearRows)}
        />
      </Card>
      <Card title="テンプレート">
        <div className="flex flex-wrap items-end gap-2">
          <Field label="この月の内容で作る">
            <input className="field" value={templateName} onChange={(event) => setTemplateName(event.target.value)} placeholder="名前" />
          </Field>
          <Button onClick={() => {
            const error = store.templateFromMonth(month, templateName)
            setNotice(error ?? `「${templateName}」を保存しました`)
            if (!error) setTemplateName('')
          }}>テンプレートを保存</Button>
        </div>
        <ul className="mt-3 grid gap-3">
          {data.templates.map((template) => (
            <li key={template.id} className="border-t border-[var(--line)] pt-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{template.name} <span className="badge">{TEMPLATE_KIND_LABEL[template.kind]}</span></p>
                <span className="flex gap-2">
                  <Button onClick={() => report(store.duplicateTemplate(template.id), 'テンプレートを複製しました')}>複製</Button>
                  <Button onClick={() => report(store.removeTemplate(template.id), 'テンプレートを削除しました')}>削除</Button>
                </span>
              </div>
              <ul className="mt-2 muted">
                {template.items.map((item) => (
                  <li key={item.id}>{item.name} · {KIND_LABEL[item.kind]} · {item.amount.toLocaleString('ja-JP')}円</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="定期の収入・支出・積立">
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="名前"><input className="field" value={recurringDraft.name} onChange={(event) => setRecurringDraft({ ...recurringDraft, name: event.target.value })} /></Field>
          <Field label="区分">
            <select className="select" value={recurringDraft.kind} onChange={(event) => setRecurringDraft({ ...recurringDraft, kind: event.target.value as CashflowKind })}>
              {CASHFLOW_KINDS.map((kind) => <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}
            </select>
          </Field>
          <Field label="金額"><input className="field" inputMode="numeric" value={recurringDraft.amount} onChange={(event) => setRecurringDraft({ ...recurringDraft, amount: event.target.value })} /></Field>
          <div className="self-end">
            <Button onClick={() => {
              const amount = parseYen(recurringDraft.amount)
              if (amount == null) {
                setNotice('金額は0以上の整数にしてください')
                return
              }
              const item: RecurringItem = {
                id: createId(),
                name: recurringDraft.name,
                kind: recurringDraft.kind,
                amount,
                active: true,
                scope: 'personal',
              }
              const error = store.saveRecurring(item)
              setNotice(error ?? '定期項目を保存しました')
              if (!error) setRecurringDraft({ name: '', kind: recurringDraft.kind, amount: '' })
            }}>追加</Button>
          </div>
        </div>
        <ul className="mt-3 grid gap-2">
          {data.recurring.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={item.active} onChange={() => store.saveRecurring({ ...item, active: !item.active })} />
                {item.name} · {KIND_LABEL[item.kind]} · <Money value={item.amount} />
              </label>
              <Button onClick={() => report(store.removeRecurring(item.id), '定期項目を削除しました')}>削除</Button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

function ItemList({ items, onNotice }: { items: CashflowItem[]; onNotice: (message: string) => void }) {
  const store = useStore()
  const [editing, setEditing] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [name, setName] = useState('')
  if (items.length === 0) return <p className="text-sm muted">ありません。</p>
  return (
    <ul className="grid gap-2">
      {items.map((item) => (
        <li key={item.id} className="grid gap-2 border-b border-[var(--line)] pb-2 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <p>{item.name}</p>
            <p className="text-xs muted">{item.status === 'suggested' ? '候補' : '確認済み'} · {sourceLabel(item.source)}</p>
          </div>
          {editing === item.id ? (
            <div className="flex flex-wrap items-center gap-2">
              <input className="field max-w-40" value={name} onChange={(event) => setName(event.target.value)} />
              <input className="field max-w-32" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} />
              <Button tone="primary" onClick={() => {
                const parsed = parseYen(amount)
                if (parsed == null) {
                  onNotice('金額は0以上の整数にしてください')
                  return
                }
                const error = store.saveItem({ ...item, name, amount: parsed })
                onNotice(error ?? '明細を保存しました')
                if (!error) setEditing(null)
              }}>保存</Button>
              <Button onClick={() => setEditing(null)}>閉じる</Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Money value={item.amount} />
              <Button onClick={() => { setEditing(item.id); setName(item.name); setAmount(String(item.amount)) }}>編集</Button>
              <Button onClick={() => onNotice(store.removeItem(item.id) ?? '明細を削除しました')}>削除</Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

function sourceLabel(source: CashflowItem['source']): string {
  if (source === 'copied') return 'コピー'
  if (source === 'template') return 'テンプレート'
  if (source === 'recurring') return '定期候補'
  return '手入力'
}
