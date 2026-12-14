import { useEffect, useState, type FormEvent } from 'react'
import { cashflowTargets, type CashflowTarget, type CashflowTargetRef } from '../domain/cashflowTargets.ts'
import type { LifeEvent, LifeEventInput, MonthlyCashflowInput } from '../domain/lifeEvents.ts'
import { formatSignedYen, formatYen, parseYen } from '../domain/money.ts'
import { availableScenarios, scenarioPath } from '../domain/scenarios.ts'
import { prepareEvent, type EventRequest } from '../engine/eventApproval.ts'
import { useStore } from '../state/store.tsx'
import { Button, Card, Field, Notice } from './ui.tsx'

export function LifeEvents({ scenarioId, timelineRequest }: { scenarioId?: string; timelineRequest?: { month: string } }) {
  const store = useStore()
  const [editing, setEditing] = useState<LifeEvent | 'new' | 'income' | 'monthly' | null>(null)
  const [executing, setExecuting] = useState<string | null>(null)
  const [review, setReview] = useState<EventRequest | null>(null)
  const [pendingCancel, setPendingCancel] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (timelineRequest) { setReview(null); setEditing('new') }
  }, [timelineRequest])
  const data = store.data
  if (!data) return null
  const scenarios = availableScenarios(data)
  const targets = cashflowTargets(data.templates)
  const revised = new Set(data.lifeEvents.map(({ previousId }) => previousId))
  const act = async (action: () => Promise<string | null>, success: string, done: () => void) => {
    setBusy(true)
    const error = await action()
    setBusy(false)
    setNotice(error ?? success)
    if (!error) done()
  }
  return (
    <Card title="ライフイベント">
      <div className="grid gap-3" id="life-events" tabIndex={-1}>
        <p className="text-sm muted">旅行や引っ越しの一時支出、一時収入、副業や家賃の継続収支を、選んだシナリオで試算できます。</p>
        {notice ? <Notice>{notice}</Notice> : null}
        {editing ? <EventForm key={typeof editing === 'string' ? editing : editing.id} previous={typeof editing === 'string' ? null : editing}
          suggestedMonth={timelineRequest?.month} onceIncome={editing === 'income' || (typeof editing !== 'string' && editing.onceIncome === true)} monthly={editing === 'monthly' || (typeof editing !== 'string' && !!editing.monthly)} targets={targets}
          busy={busy} close={() => setEditing(null)} save={(input, id) => {
            void act(() => store.saveEvent(input, id), 'イベントを保存しました。シナリオへの反映は承認後です。', () => setEditing(null))
          }} /> : <div className="flex flex-wrap gap-2">
          <Button onClick={() => { setReview(null); setEditing('new') }}>一時支出イベントを追加</Button>
          <Button onClick={() => { setReview(null); setEditing('income') }}>一時収入イベントを追加</Button>
          <Button onClick={() => { setReview(null); setEditing('monthly') }}>継続収支を追加</Button>
        </div>}
        {data.lifeEvents.length ? <ul className="grid gap-2">{data.lifeEvents.map((event) => {
          const isRevised = revised.has(event.id)
          const parts = data.appliedParts.filter(({ eventId }) => eventId === event.id)
          const active = parts.filter(({ cancelledAt }) => cancelledAt === null)
          const execution = data.eventExecutions.find(({ seriesId }) => seriesId === event.seriesId)
          const inScenario = parts.find((part) => part.scenarioId === scenarioId)
          const ref = event.monthly?.target
          const targetName = ref ? targets.find((item) => targetKey(item) === targetKey(ref))?.name ?? '置換先を要確認' : ''
          const status = execution ? `実行済み　${execution.month}　${formatYen(execution.amount)}` : event.cancelledAt ? '予定取消済み' : event.stage === 'planned' ? '予定' : '検討中'
          return <li key={event.id} id={`event-${event.id}`} tabIndex={-1}
            className="min-w-0 rounded-lg border border-[var(--line)] p-3 text-sm">
            <h3 className="break-words font-semibold">{event.title}</h3>
            <p className="muted">{status}{isRevised ? '・変更案あり' : ''}
              {inScenario && !execution ? inScenario.cancelledAt ? '・選択中のシナリオで反映取消済み' : '・選択中のシナリオに反映済み（実行の記録なし）' : ''}</p>
            {event.monthly ? <p>{monthlyLabel(event.monthly.direction, event.monthly.operation)}{targetName ? ` ／ ${targetName}` : ''}</p> : null}
            <p>{event.amount.kind === 'unknown' ? event.monthly ? '月額未確認' : event.onceIncome ? '収入額未確認' : '支出額未確認' : `${event.amount.kind === 'estimate' ? '概算 ' : ''}${formatYen(event.amount.yen)}`}
              {' ／ '}{timingText(event.timing)}{event.monthly ? ` 〜 ${event.monthly.end.kind === 'unknown' ? '終了時期未確認' : timingText(event.monthly.end)}` : ''}</p>
            {event.details ? <p className="whitespace-pre-wrap break-words">{event.details}</p> : null}
            {active.length ? <div className="mt-1 flex flex-wrap items-center gap-2">
              <span>反映先</span>
              {active.map((part) => {
                const target = data.scenarios.find(({ id }) => id === part.scenarioId)
                return target?.archivedAt
                  ? <span key={part.id} className="break-words">{target.name}（一覧から除外済み）</span>
                  : <a key={part.id} className="break-words underline" href={scenarioPath(part.scenarioId)}>{target?.name}</a>
              })}
            </div> : null}
            {!execution && !event.cancelledAt && !isRevised ? <div className="mt-2 flex flex-wrap gap-2">
              <Button disabled={busy || !!editing} onClick={() => { setEditing(null); setPendingCancel(null); setReview({
                eventId: event.id, scenarioId: scenarioId ?? scenarios[0]?.id ?? '',
              }) }}>反映前後を試算</Button>
              <Button disabled={busy} onClick={() => { setReview(null); setPendingCancel(null); setEditing(event) }}>変更案を作る</Button>
              {event.kind !== 'monthly-cashflow' && event.stage === 'planned' ? <Button disabled={busy} onClick={() => {
                setReview(null); setExecuting(event.id)
              }}>実行内容を記録</Button> : null}
              {!active.length ? <Button disabled={busy} onClick={() => { setReview(null); setPendingCancel(event.id) }}>予定を取り消す</Button> : null}
            </div> : null}
            {executing === event.id ? <form className="mt-3 grid gap-2" onSubmit={(form) => {
              form.preventDefault()
              const values = new FormData(form.currentTarget)
              const amount = parseYen(String(values.get('paid')))
              if (amount === null) { setNotice('実際の金額を入力してください。'); return }
              void act(() => store.recordExecution({ eventId: event.id, month: String(values.get('paidMonth')), amount,
                post: values.has('post') }), '実行内容を保存しました。', () => setExecuting(null))
            }}>
              <Field label="実行年月"><input className="field" name="paidMonth" type="month" required /></Field>
              <Field label={event.onceIncome ? '実際の収入額（円）' : '実際の支出額（円）'}><input className="field" name="paid" type="number" min={0} step={1} required /></Field>
              <label className="flex gap-2"><input type="checkbox" name="post" />未記帳なので、この{event.onceIncome ? '収入' : '支出'}を確定収支にも追加する</label>
              <p className="muted">保存後はこの予定を将来の試算から外します。収支明細への追加は上の選択がある場合に行います。</p>
              <div className="flex flex-wrap gap-2"><Button type="submit" tone="primary" disabled={busy}>確認して実行を記録</Button>
                <Button disabled={busy} onClick={() => setExecuting(null)}>やめる</Button></div>
            </form> : null}
            {pendingCancel === event.id ? <div className="mt-2 flex flex-wrap gap-2">
              <Button tone="primary" disabled={busy} onClick={() => { void act(() => store.cancelEvent(event.id),
                '予定を取り消しました。', () => setPendingCancel(null)) }}>予定の取消を確定</Button>
              <Button disabled={busy} onClick={() => setPendingCancel(null)}>やめる</Button>
            </div> : null}
            {review?.eventId === event.id ? <EventReview key={event.id} request={review} setRequest={setReview} busy={busy}
              approve={(request, token) => { void act(() => store.approveEvent(request, token),
                'イベントをシナリオに反映しました。', () => setReview(null)) }} /> : null}
          </li>
        })}</ul> : null}
      </div>
    </Card>
  )
}

function targetKey(ref: CashflowTargetRef | null): string {
  return ref ? JSON.stringify([ref.templateId, ref.itemId]) : ''
}

function timingText(timing: LifeEventInput['timing'] | MonthlyCashflowInput['end']): string {
  if (timing.kind === 'month') return timing.value
  if (timing.kind === 'year') return `${timing.value}年（月未定）`
  return timing.kind === 'open' ? '終了時期未定' : '時期未定'
}

function monthlyLabel(direction: MonthlyCashflowInput['direction'], operation: MonthlyCashflowInput['operation']): string {
  return `${direction === 'income' ? '収入' : '支出'}の${operation === 'add' ? '追加' : '置換'}`
}

const MONTHLY_TYPES = [
  { direction: 'income', operation: 'add' }, { direction: 'expense', operation: 'add' },
  { direction: 'income', operation: 'replace' }, { direction: 'expense', operation: 'replace' },
] as const

function EventForm({ previous, suggestedMonth, onceIncome, monthly, targets, busy, close, save }: {
  previous: LifeEvent | null; suggestedMonth?: string; onceIncome: boolean; monthly: boolean; targets: CashflowTarget[]; busy: boolean; close: () => void
  save: (input: LifeEventInput, id: string | null) => void }) {
  const [amountKind, setAmountKind] = useState<LifeEventInput['amount']['kind']>(previous?.amount.kind ?? 'unknown')
  const [timingKind, setTimingKind] = useState<LifeEventInput['timing']['kind']>(previous?.timing.kind ?? (suggestedMonth ? 'month' : 'unknown'))
  const previousMonthly = previous?.monthly
  const [endKind, setEndKind] = useState<MonthlyCashflowInput['end']['kind']>(previousMonthly?.end.kind ?? 'unknown')
  const [type, setType] = useState(() => MONTHLY_TYPES.find((item) => item.direction === previousMonthly?.direction
    && item.operation === previousMonthly.operation) ?? MONTHLY_TYPES[0])
  const [selectedTarget, setTarget] = useState(targetKey(previousMonthly?.target ?? null))
  const matching = targets.filter(({ direction }) => direction === type.direction)
  const chosen = matching.find((item) => targetKey(item) === selectedTarget)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const stage = fields.get('stage') === 'planned' ? 'planned' : 'considering'
    const rawAmount = String(fields.get('amount') ?? '').trim()
    const priorTarget = previousMonthly?.target ?? null
    const target = chosen ? { templateId: chosen.templateId, itemId: chosen.itemId }
      : selectedTarget === targetKey(priorTarget) ? priorTarget : null
    const end: MonthlyCashflowInput['end'] = endKind === 'unknown' || endKind === 'open' ? { kind: endKind }
      : { kind: endKind, value: String(fields.get('end') ?? '') }
    save({
      ...(onceIncome ? { onceIncome: true } : {}),
      ...(monthly ? { monthly: { ...type, target: type.operation === 'replace' ? target : null, end } } : {}),
      title: String(fields.get('title') ?? ''), details: String(fields.get('details') ?? ''), stage,
      amount: amountKind === 'unknown' || !rawAmount ? { kind: 'unknown' } : { kind: amountKind, yen: Number(rawAmount) },
      timing: timingKind === 'unknown' ? { kind: 'unknown' } : { kind: timingKind, value: String(fields.get('timing') ?? '') },
    }, previous?.id ?? null)
  }
  return <form onSubmit={submit} className="grid gap-3 rounded-lg border border-[var(--line)] p-3">
    <h3 className="text-sm font-semibold">{previous ? `「${previous.title}」の変更案` : monthly ? '継続収支の予定' : onceIncome ? '一時収入イベント' : '一時支出イベント'}</h3>
    {previous ? <p className="text-sm muted">変更案は別の版として保存します。反映済みの条件は、該当部品を取り消して変更案を承認すると変更できます。</p> : null}
    <Field label="イベント名"><input className="field" name="title" required defaultValue={previous?.title} placeholder="例　旅行、引っ越し" /></Field>
    <Field label="内容"><textarea className="field" name="details" defaultValue={previous?.details} /></Field>
    <Field label="予定の状態"><select className="select" name="stage" defaultValue={previous?.stage ?? 'planned'}>
      <option value="planned">予定</option><option value="considering">検討中</option>
    </select></Field>
    {monthly ? <>
      <Field label="継続収支の種類"><select className="select" value={MONTHLY_TYPES.indexOf(type)} onChange={(event) => {
        setType(MONTHLY_TYPES[Number(event.target.value)])
        setTarget('')
      }}>{MONTHLY_TYPES.map(({ direction, operation }, i) =>
        <option key={i} value={i}>{monthlyLabel(direction, operation)}</option>)}</select></Field>
      {type.operation === 'replace' ? <Field label="通常月の置換先">
        <select className="select min-w-0" value={selectedTarget} onChange={(event) => setTarget(event.target.value)}>
          <option value="">未確認</option>
          {selectedTarget && !chosen ? <option value={selectedTarget}>以前の参照先（要確認）</option> : null}
          {matching.map((item, i) => <option key={targetKey(item)} value={targetKey(item)}>
            {item.group ? `${item.group} / ` : ''}{item.name} · {formatYen(item.amount)} · 明細{i + 1}
          </option>)}
        </select>
        {!matching.length ? <span>「収支」で通常月テンプレートを設定すると、置換先を選べます。</span> : null}
      </Field> : null}
    </> : null}
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="金額の確かさ"><select className="select" value={amountKind} onChange={(event) => setAmountKind(event.target.value as typeof amountKind)}>
        <option value="unknown">未確認</option><option value="estimate">概算</option><option value="confirmed">確定</option>
      </select></Field>
      {amountKind !== 'unknown' ? <Field label={monthly ? type.operation === 'add' ? '追加する月額（円）' : '置換後の月額（円）' : onceIncome ? '収入額（円）' : '支出額（円）'}>
        <input className="field" name="amount" inputMode="numeric" type="number" min={0} max={Number.MAX_SAFE_INTEGER} step={1}
          required defaultValue={previous && previous.amount.kind !== 'unknown' ? previous.amount.yen : undefined} />
      </Field> : null}
      <Field label={monthly ? '開始時期の指定' : '時期の指定'}><select className="select" value={timingKind} onChange={(event) => setTimingKind(event.target.value as typeof timingKind)}>
        <option value="unknown">時期未定</option><option value="year">年のみ</option><option value="month">年月</option>
      </select></Field>
      {timingKind === 'month' ? <Field label={monthly ? '開始年月' : '適用年月'}><input key="month" className="field" name="timing" type="month" required
        defaultValue={previous?.timing.kind === 'month' ? previous.timing.value : previous ? undefined : suggestedMonth} /></Field> : null}
      {timingKind === 'year' ? <Field label={monthly ? '開始年' : '予定年'}><input key="year" className="field" name="timing" inputMode="numeric" pattern="[0-9]{4}" required
        defaultValue={previous?.timing.kind === 'year' ? previous.timing.value : undefined} /></Field> : null}
      {monthly ? <>
        <Field label="終了時期の指定"><select className="select" value={endKind} onChange={(event) => setEndKind(event.target.value as typeof endKind)}>
          <option value="unknown">未確認</option><option value="open">終了時期未定（予測期間中は継続）</option>
          <option value="month">年月</option><option value="year">年のみ</option>
        </select></Field>
        {endKind === 'month' ? <Field label="終了年月"><input key="end-month" className="field" name="end" type="month" required
          defaultValue={previousMonthly?.end.kind === 'month' ? previousMonthly.end.value : undefined} /></Field> : null}
        {endKind === 'year' ? <Field label="終了年"><input key="end-year" className="field" name="end" inputMode="numeric" pattern="[0-9]{4}" required
          defaultValue={previousMonthly?.end.kind === 'year' ? previousMonthly.end.value : undefined} /></Field> : null}
      </> : null}
    </div>
    <div className="flex flex-wrap gap-2">
      <Button tone="primary" type="submit" disabled={busy}>{previous ? '変更案を保存' : 'イベントを保存'}</Button>
      <Button type="button" disabled={busy} onClick={close}>閉じる</Button>
    </div>
  </form>
}

function EventReview({ request, setRequest, approve, busy }: {
  request: EventRequest; setRequest: (request: EventRequest | null) => void
  approve: (request: EventRequest, token: string) => void; busy: boolean
}) {
  const { data } = useStore()
  const [confirmedToken, setConfirmedToken] = useState('')
  if (!data) return null
  const scenarios = availableScenarios(data)
  const preview = prepareEvent(data, request)
  const ready = 'token' in preview ? preview : null
  const comparison = ready?.part.comparison
  const change = ready?.part.changes[0]
  const afterEnd = ready?.projection.adjusted.at(-1)
  const beforeEnd = ready?.projection.original.at(-1)
  const monthly = change?.target === 'monthly-cashflow'
  return <section aria-label="イベントの試算" className="mt-3 grid gap-2 rounded-lg border border-[var(--line)] p-3">
    {scenarios.length ? <Field label="イベントの反映先"><select className="select" value={request.scenarioId} disabled={busy}
      onChange={(event) => { setConfirmedToken(''); setRequest({ ...request, scenarioId: event.target.value }) }}>
      {scenarios.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></Field> : <p>先に検討用シナリオを作成すると、反映先を指定できます。</p>}
    {scenarios.length && 'reason' in preview ? <p>未試算　{preview.reason}</p> : null}
    {comparison && ready ? <>
      <p>基準月 {ready.part.basis.month} ／ 適用月 {comparison.month} の月末</p>
      <p>現金残高　{formatYen(comparison.cashBefore)} → {formatYen(comparison.cashAfter)}</p>
      <p>純資産　{formatYen(comparison.netBefore)} → {formatYen(comparison.netAfter)}</p>
      {monthly && change ? <>
        <p>{monthlyLabel(change.direction, change.operation)}　{change.label}　{change.start} 〜 {change.end ?? '終了時期未定'}</p>
        <p>{change.itemReplacement
          ? `通常月 ${formatYen(change.itemReplacement.baseline)} → ${formatYen(change.itemReplacement.replacement)}（月額差 ${formatSignedYen(change.itemReplacement.replacement - change.itemReplacement.baseline)}）`
          : `月額 ${change.change === null ? '未確認' : formatYen(change.change)} を追加`}</p>
        {beforeEnd && afterEnd ? <p>{afterEnd.month}の月末　現金残高 {formatYen(beforeEnd.cash)} → {formatYen(afterEnd.cash)} ／ 純資産 {formatYen(beforeEnd.net)} → {formatYen(afterEnd.net)}</p> : null}
      </> : <p className="muted">{change?.direction === 'income' ? '収入' : '支出'}は適用月に1回だけ計上します。</p>}
      <p className="muted">承認すると選んだシナリオに保存され、実績・通常収支・資産残高への記帳は発生しません。</p>
      <label className="flex items-start gap-2"><input type="checkbox" checked={confirmedToken === ready.token} disabled={busy}
        onChange={(event) => setConfirmedToken(event.target.checked ? ready.token : '')} />{monthly ? '変更内容・適用期間・反映先を確認し、重複がないことを確かめました'
           : change?.direction === 'income' ? '収入額・適用月・反映先を確認しました' : '支出額・適用月・反映先を確認し、同じ支出が試算に含まれていないことを確かめました'}</label>
      <div><Button tone="primary" disabled={busy || confirmedToken !== ready.token} onClick={() => approve(request, confirmedToken)}>承認してシナリオに反映</Button></div>
    </> : null}
    <div><Button disabled={busy} onClick={() => setRequest(null)}>試算を閉じる</Button></div>
  </section>
}
