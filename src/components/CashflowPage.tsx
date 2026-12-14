import { useEffect, useState } from 'react'
import { normalTemplate } from '../domain/cashflowTargets.ts'
import { bucketItems, itemsInMonth, summarizeMonth, summarizeYear, sumField, sumRemainders } from '../domain/cashflow.ts'
import { expenseHeadings, suggestHeading } from '../domain/heading.ts'
import { createId } from '../domain/ids.ts'
import { CASHFLOW_KINDS, KIND_LABEL, TEMPLATE_KIND_LABEL } from '../domain/labels.ts'
import { parseYen } from '../domain/money.ts'
import { currentMonth, latestMonth, shiftMonth, yearOf } from '../domain/months.ts'
import type { CashflowItem, CashflowKind, RecurringItem } from '../domain/types.ts'
import { useStore } from '../state/store.tsx'
import { YearTable } from './Charts.tsx'
import { CashflowBar } from './CashflowBar.tsx'
import { AmountButton, YenPad } from './YenPad.tsx'
import { Button, Card, Field, Money, Notice, TextInput } from './ui.tsx'

export function CashflowPage() {
  const store = useStore()
  const data = store.data
  const [month, setMonth] = useState(() => latestMonth(data?.items.map((item) => item.month) ?? [], currentMonth()))
  const [notice, setNotice] = useState('')
  const [templateId, setTemplateId] = useState(data?.templates[0]?.id ?? '')
  const [templateName, setTemplateName] = useState('')
  const [addingLineTo, setAddingLineTo] = useState<string | null>(null)
  const [normalCandidate, setNormalCandidate] = useState<string | null>(null)
  const [editingLine, setEditingLine] = useState<{ templateId: string; id: string; name: string; amount: string } | null>(null)
  const [draft, setDraft] = useState({ group: '', name: '', kind: 'variable' as CashflowKind, amount: '' })
  const [groupLocked, setGroupLocked] = useState(false)
  const [adding, setAdding] = useState(false)
  const [recurringDraft, setRecurringDraft] = useState({ group: '', name: '', kind: 'fixed' as CashflowKind, amount: '' })
  const [recurringLocked, setRecurringLocked] = useState(false)
  useEffect(() => {
    if (!adding) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('.pad')) setAdding(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [adding])
  if (!data) return null
  const monthItems = itemsInMonth(data.items, month)
  const summary = summarizeMonth(data.items, month)
  const yearRows = summarizeYear(data.items, yearOf(month))
  const suggested = monthItems.filter((item) => item.status === 'suggested').length
  const headings = expenseHeadings([
    ...data.items.map((item) => item.group),
    ...data.recurring.map((item) => item.group),
    ...data.templates.flatMap((template) => template.items.map((item) => item.group)),
  ])
  const namedGroups = data.items.map((item) => ({ name: item.name, group: item.group }))

  const report = (error: string | null, success: string) => setNotice(error ?? success)

  const addItem = () => {
    const amount = parseYen(draft.amount)
    if (amount == null) {
      setNotice('金額は0以上の整数にしてください')
      return
    }
    const item: CashflowItem = {
      id: createId(),
      month,
      group: draft.group,
      name: draft.name,
      kind: draft.kind,
      amount,
      status: 'confirmed',
      source: 'manual',
      scope: 'personal',
    }
    const error = store.saveItem(item)
    setNotice(error ?? '明細を追加しました')
    if (!error) {
      setDraft({ group: draft.group, name: '', kind: draft.kind, amount: '' })
      setAdding(false)
    }
  }

  return (
    <div className="grid gap-3 pb-20">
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
        <p className="mt-2 text-xs muted">月全体のコピーとテンプレート適用は、明細が1件でもある月にはしません。</p>
      </Card>
      {CASHFLOW_KINDS.map((kind) => {
        const kindItems = monthItems.filter((item) => item.kind === kind)
        return (
          <Card key={kind} title={KIND_LABEL[kind]}>
            <ItemList items={kindItems} headings={headings} onNotice={setNotice} />
            {kindItems.length > 0 ? <KindCopy month={month} kind={kind} onNotice={setNotice} /> : null}
          </Card>
        )
      })}
      {adding ? (
        <>
          <button type="button" className="add-backdrop" aria-label="閉じる" onClick={() => setAdding(false)} />
          <section className="add-sheet card p-4" role="dialog" aria-label="明細を追加">
            <h2 className="mb-3 text-sm font-semibold">明細を追加</h2>
            <div className="grid gap-3">
              <Field label="費目">
                <HeadingSelect
                  value={draft.group}
                  headings={headings}
                  onChange={(group) => {
                    setGroupLocked(true)
                    setDraft({ ...draft, group })
                  }}
                />
              </Field>
              <Field label="名前">
                <TextInput
                  value={draft.name}
                  onChange={(name) => setDraft({
                    ...draft,
                    name,
                    group: groupLocked ? draft.group : suggestHeading(name, namedGroups),
                  })}
                />
              </Field>
              <Field label="区分">
                <select className="select" value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as CashflowKind })}>
                  {CASHFLOW_KINDS.map((kind) => <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}
                </select>
              </Field>
              <AmountButton label="金額" value={draft.amount} onChange={(amount) => setDraft({ ...draft, amount })} />
              <Button tone="primary" onClick={addItem}>追加</Button>
            </div>
            <p className="mt-2 text-xs muted">名前から費目を選びます。選び直したあとはそのままです。同じ費目の明細は、その見出しの下に並びます。見出しの金額は中の合計で、月の合計にはもう一度足しません。</p>
            <p className="mt-1 text-xs muted">手入力は確認済みになります。コピー、テンプレート、定期候補は確認するまで候補のままです。</p>
          </section>
        </>
      ) : null}
      <button type="button" className="add-fab" aria-label={adding ? '閉じる' : '明細を追加'} onClick={() => {
        if (adding) {
          setAdding(false)
          return
        }
        setGroupLocked(false)
        setDraft((current) => ({ ...current, group: '', name: '', amount: '' }))
        setAdding(true)
      }}>
        {adding ? '×' : '+'}
      </button>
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
            <TextInput value={templateName} onChange={setTemplateName} placeholder="名前" />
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
                <span className="flex flex-wrap gap-2">
                  {normalTemplate(data.templates)?.id !== template.id ? <Button onClick={() => setNormalCandidate(template.id)}>通常月に設定</Button> : null}
                  <Button onClick={() => report(store.duplicateTemplate(template.id), 'テンプレートを複製しました')}>複製</Button>
                  <Button onClick={() => report(store.removeTemplate(template.id), 'テンプレートを削除しました')}>削除</Button>
                </span>
              </div>
              {normalCandidate === template.id ? <div className="my-2 grid gap-2">
                <p>今後の試算の通常月を切り替えます。以前のテンプレートを参照する置換部品は、参照先を確認するまで未試算になります。</p>
                <div className="flex flex-wrap gap-2">
                  <Button tone="primary" onClick={() => {
                    report(store.setNormalTemplate(template.id), '通常月テンプレートを切り替えました')
                    setNormalCandidate(null)
                  }}>通常月の設定を確定</Button>
                  <Button onClick={() => setNormalCandidate(null)}>やめる</Button>
                </div>
              </div> : null}
              {normalTemplate(data.templates)?.id === template.id ? <div className="mt-2">
                {addingLineTo === template.id ? <form className="grid gap-2 sm:grid-cols-3" onSubmit={(event) => {
                  event.preventDefault()
                  const fields = new FormData(event.currentTarget)
                  const amount = parseYen(String(fields.get('amount') ?? ''))
                  if (amount === null) { setNotice('金額を確認してください'); return }
                  const error = store.saveTemplate({ ...template, items: [...template.items, { id: createId(), name: String(fields.get('name')),
                    group: '', kind: fields.get('kind') as CashflowKind, amount }] })
                  report(error, '通常月に明細を追加しました')
                  if (!error) setAddingLineTo(null)
                }}>
                  <Field label="通常月に加える明細名"><input className="field" name="name" required /></Field>
                  <Field label="通常月の明細区分"><select className="select" name="kind">{CASHFLOW_KINDS.map((kind) =>
                    <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}</select></Field>
                  <Field label="通常月の明細額（円）"><input className="field" name="amount" type="number" required min={0} step={1} /></Field>
                  <div className="flex flex-wrap gap-2 sm:col-span-3"><Button type="submit">通常月に保存</Button><Button onClick={() => setAddingLineTo(null)}>閉じる</Button></div>
                </form> : <Button onClick={() => setAddingLineTo(template.id)}>通常月に明細を追加</Button>}
              </div> : null}
              <ul className="mt-2 grid gap-2">
                {template.items.map((item) => (
                  <li key={item.id}>
                    {editingLine?.templateId === template.id && editingLine.id === item.id
                      ? <form className="grid gap-2" onSubmit={(event) => {
                        event.preventDefault()
                        const amount = parseYen(editingLine.amount)
                        if (amount === null) { setNotice('金額は0以上の整数にしてください'); return }
                        const error = store.saveTemplate({ ...template, items: template.items.map((line) =>
                          line.id === item.id ? { ...line, name: editingLine.name, amount } : line) })
                        report(error, 'テンプレートの明細を保存しました')
                        if (!error) setEditingLine(null)
                      }}>
                        <Field label="テンプレート明細の名前"><TextInput value={editingLine.name} onChange={(name) => setEditingLine({ ...editingLine, name })} required /></Field>
                        <Field label="テンプレート明細の月額"><TextInput inputMode="numeric" value={editingLine.amount} onChange={(amount) => setEditingLine({ ...editingLine, amount })} required /></Field>
                        <div className="flex flex-wrap gap-2">
                          <Button type="submit" tone="primary">明細を保存</Button>
                          <Button onClick={() => setEditingLine(null)}>やめる</Button>
                        </div>
                      </form>
                      : <div className="flex flex-wrap items-center gap-2">
                        <span className="break-words muted">{itemLabel(item.group, item.name)} · {KIND_LABEL[item.kind]} · {item.amount.toLocaleString('ja-JP')}円</span>
                        {normalTemplate(data.templates)?.id === template.id ? <Button onClick={() =>
                          setEditingLine({ templateId: template.id, id: item.id, name: item.name, amount: String(item.amount) })}>編集</Button> : null}
                      </div>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="定期の収入・支出・積立">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="費目">
            <HeadingSelect
              value={recurringDraft.group}
              headings={headings}
              onChange={(group) => {
                setRecurringLocked(true)
                setRecurringDraft({ ...recurringDraft, group })
              }}
            />
          </Field>
          <Field label="名前">
            <TextInput
              value={recurringDraft.name}
              onChange={(name) => setRecurringDraft({
                ...recurringDraft,
                name,
                group: recurringLocked ? recurringDraft.group : suggestHeading(name, namedGroups),
              })}
            />
          </Field>
          <Field label="区分">
            <select className="select" value={recurringDraft.kind} onChange={(event) => setRecurringDraft({ ...recurringDraft, kind: event.target.value as CashflowKind })}>
              {CASHFLOW_KINDS.map((kind) => <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}
            </select>
          </Field>
          <AmountButton label="金額" value={recurringDraft.amount} onChange={(amount) => setRecurringDraft({ ...recurringDraft, amount })} />
          <div>
            <Button onClick={() => {
              const amount = parseYen(recurringDraft.amount)
              if (amount == null) {
                setNotice('金額は0以上の整数にしてください')
                return
              }
              const item: RecurringItem = {
                id: createId(),
                group: recurringDraft.group,
                name: recurringDraft.name,
                kind: recurringDraft.kind,
                amount,
                active: true,
                scope: 'personal',
              }
              const error = store.saveRecurring(item)
              setNotice(error ?? '定期項目を保存しました')
              if (!error) setRecurringDraft({ group: recurringDraft.group, name: '', kind: recurringDraft.kind, amount: '' })
            }}>追加</Button>
          </div>
        </div>
        <ul className="mt-3 grid gap-2">
          {data.recurring.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={item.active} onChange={() => store.saveRecurring({ ...item, active: !item.active })} />
                {itemLabel(item.group, item.name)} · {KIND_LABEL[item.kind]} · <Money value={item.amount} />
              </label>
              <Button onClick={() => report(store.removeRecurring(item.id), '定期項目を削除しました')}>削除</Button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

const OTHER_HEADING = '__other__'

function HeadingSelect({ value, headings, onChange }: { value: string; headings: string[]; onChange: (next: string) => void }) {
  const headingKey = headings.join('\u0000')
  const [custom, setCustom] = useState(value !== '' && !headings.includes(value))
  useEffect(() => {
    if (value !== '' && headingKey.split('\u0000').includes(value)) setCustom(false)
  }, [value, headingKey])
  const selectValue = custom || (value !== '' && !headings.includes(value)) ? OTHER_HEADING : value
  return (
    <div className="grid gap-2">
      <select
        className="select"
        value={selectValue}
        onChange={(event) => {
          const next = event.target.value
          if (next === OTHER_HEADING) {
            setCustom(true)
            onChange(headings.includes(value) ? '' : value)
            return
          }
          setCustom(false)
          onChange(next)
        }}
      >
        <option value="">1行のまま</option>
        {headings.map((heading) => <option key={heading} value={heading}>{heading}</option>)}
        <option value={OTHER_HEADING}>その他（手入力）</option>
      </select>
      {selectValue === OTHER_HEADING ? <TextInput value={value} onChange={onChange} aria-label="費目名" placeholder="費目名" /> : null}
    </div>
  )
}

function KindCopy({ month, kind, onNotice }: { month: string; kind: CashflowKind; onNotice: (message: string) => void }) {
  const store = useStore()
  const [to, setTo] = useState(() => shiftMonth(month, 1))
  useEffect(() => {
    setTo(shiftMonth(month, 1))
  }, [month])
  return (
    <div className="mt-3 grid gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="コピー先">
          <input className="field" type="month" value={to} onChange={(event) => setTo(event.target.value)} />
        </Field>
        <Button onClick={() => onNotice(store.copyKind(month, to, kind) ?? `${KIND_LABEL[kind]}を ${to} へ候補としてコピーしました`)}>
          {KIND_LABEL[kind]}をコピー
        </Button>
      </div>
      <p className="text-xs muted">同じ区分が既にある月にはコピーしません。コピー先では候補になります。</p>
    </div>
  )
}

function ItemList({ items, headings, onNotice }: { items: CashflowItem[]; headings: string[]; onNotice: (message: string) => void }) {
  const store = useStore()
  const [editing, setEditing] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [name, setName] = useState('')
  const [group, setGroup] = useState('')
  const [kind, setKind] = useState<CashflowKind>('fixed')
  const [pad, setPad] = useState<CashflowItem | null>(null)
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  if (items.length === 0) return <p className="text-sm muted">ありません。</p>
  const buckets = bucketItems(items)
  const startEdit = (item: CashflowItem) => {
    setEditing(item.id)
    setName(item.name)
    setGroup(item.group)
    setKind(item.kind)
    setAmount(String(item.amount))
  }
  return (
    <>
    <ul className="grid gap-2">
      {buckets.map((bucket) => bucket.group === '' ? (
        <ItemRow
          key={bucket.items[0].id}
          item={bucket.items[0]}
          editing={editing === bucket.items[0].id}
          name={name}
          group={group}
          kind={kind}
          amount={amount}
          headings={headings}
          onName={setName}
          onGroup={setGroup}
          onKind={setKind}
          onAmount={setAmount}
          onEdit={() => startEdit(bucket.items[0])}
          onCloseEdit={() => setEditing(null)}
          onPad={() => setPad(bucket.items[0])}
          onNotice={onNotice}
          onSave={(item) => store.saveItem(item)}
          onRemove={(id) => store.removeItem(id)}
        />
      ) : (
        <li key={bucket.id} className="grid gap-2 border-b border-[var(--line)] pb-2">
          <button
            type="button"
            className="flex items-center justify-between gap-3 text-left"
            aria-expanded={!closed[bucket.id]}
            onClick={() => setClosed((current) => ({ ...current, [bucket.id]: !current[bucket.id] }))}
          >
            <span className="font-medium">{bucket.group}</span>
            <span className="num font-semibold">{bucket.amount.toLocaleString('ja-JP')}円</span>
          </button>
          {closed[bucket.id] ? null : (
            <ul className="grid gap-2 border-l border-[var(--line)] pl-3">
              {bucket.items.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  editing={editing === item.id}
                  name={name}
                  group={group}
                  kind={kind}
                  amount={amount}
                  headings={headings}
                  onName={setName}
                  onGroup={setGroup}
                  onKind={setKind}
                  onAmount={setAmount}
                  onEdit={() => startEdit(item)}
                  onCloseEdit={() => setEditing(null)}
                  onPad={() => setPad(item)}
                  onNotice={onNotice}
                  onSave={(next) => store.saveItem(next)}
                  onRemove={(id) => store.removeItem(id)}
                />
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
    {pad ? (
      <YenPad
        title={`${itemLabel(pad.group, pad.name)}の金額`}
        initial={String(pad.amount)}
        onClose={() => setPad(null)}
        onCommit={(value) => {
          const error = store.saveItem({ ...pad, amount: value })
          onNotice(error ?? `${pad.name}の金額を更新しました`)
          if (!error) setPad(null)
        }}
      />
    ) : null}
    </>
  )
}

function ItemRow({
  item,
  editing,
  name,
  group,
  kind,
  amount,
  headings,
  onName,
  onGroup,
  onKind,
  onAmount,
  onEdit,
  onCloseEdit,
  onPad,
  onNotice,
  onSave,
  onRemove,
}: {
  item: CashflowItem
  editing: boolean
  name: string
  group: string
  kind: CashflowKind
  amount: string
  headings: string[]
  onName: (value: string) => void
  onGroup: (value: string) => void
  onKind: (value: CashflowKind) => void
  onAmount: (value: string) => void
  onEdit: () => void
  onCloseEdit: () => void
  onPad: () => void
  onNotice: (message: string) => void
  onSave: (item: CashflowItem) => string | null
  onRemove: (id: string) => string | null
}) {
  return (
    <li className="grid gap-2 border-b border-[var(--line)] pb-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p>{item.name}</p>
          <p className="text-xs muted">{item.status === 'suggested' ? '候補' : '確認済み'} · {sourceLabel(item.source)}</p>
        </div>
        {editing ? null : (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="num font-medium" onClick={onPad} aria-label={`${item.name}の金額を編集`}>
              {item.amount.toLocaleString('ja-JP')}円
            </button>
            <Button onClick={onEdit}>編集</Button>
            <Button onClick={() => onNotice(onRemove(item.id) ?? '明細を削除しました')}>削除</Button>
          </div>
        )}
      </div>
      {editing ? (
        <div className="grid gap-2">
          <Field label="費目"><HeadingSelect value={group} headings={headings} onChange={onGroup} /></Field>
          <Field label="名前"><TextInput value={name} onChange={onName} aria-label="名前" /></Field>
          <Field label="区分">
            <select className="select" aria-label="区分" value={kind} onChange={(event) => onKind(event.target.value as CashflowKind)}>
              {CASHFLOW_KINDS.map((option) => <option key={option} value={option}>{KIND_LABEL[option]}</option>)}
            </select>
          </Field>
          <AmountButton label="金額" value={amount} onChange={onAmount} />
          <div className="flex gap-2">
            <Button tone="primary" onClick={() => {
              const parsed = parseYen(amount)
              if (parsed == null) {
                onNotice('金額は0以上の整数にしてください')
                return
              }
              const error = onSave({ ...item, name, group, kind, amount: parsed })
              onNotice(error ?? '明細を保存しました')
              if (!error) onCloseEdit()
            }}>保存</Button>
            <Button onClick={onCloseEdit}>閉じる</Button>
          </div>
        </div>
      ) : null}
    </li>
  )
}

function itemLabel(group: string, name: string): string {
  return group.trim() === '' ? name : `${group.trim()} / ${name}`
}

function sourceLabel(source: CashflowItem['source']): string {
  if (source === 'copied') return 'コピー'
  if (source === 'template') return 'テンプレート'
  if (source === 'recurring') return '定期候補'
  return '手入力'
}
