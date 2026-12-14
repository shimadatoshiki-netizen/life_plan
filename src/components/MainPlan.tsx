import { useState } from 'react'
import { formatYen } from '../domain/money.ts'
import { shiftMonth } from '../domain/months.ts'
import type { PlanSnapshot } from '../domain/planRecords.ts'
import { scenarioPath } from '../domain/scenarios.ts'
import { reviewAdoption } from '../engine/planAdoption.ts'
import { useStore } from '../state/store.tsx'
import { Button, Card, Field, Notice } from './ui.tsx'

export function MainPlan({ scenarioId }: { scenarioId?: string }) {
  const store = useStore()
  const [reviewed, setReviewed] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  if (!store.data) return null
  const active = store.data.planSnapshots[0]
  const candidate = scenarioId ? reviewAdoption(store.data, scenarioId) : null
  const latest = active ? reviewAdoption(store.data, active.scenarioId)?.candidate : undefined
  const original = active?.points.at(-1)
  const sameMonth = latest?.points.find(({ month }) => month === original?.month)
  const save = async () => {
    if (!scenarioId || !reviewed) return
    setBusy(true)
    const error = await store.adoptPlan(scenarioId, reason, reviewed)
    setBusy(false)
    setNotice(error ?? 'メインプランの採用を記録しました。')
    if (!error) { setReviewed(null); setReason('') }
  }
  return <Card title="メインプラン">
    <div className="grid gap-3 text-sm">
      {notice ? <Notice>{notice}</Notice> : null}
      {active ? <>
        <p>採用中　<a className="break-words font-semibold underline" href={scenarioPath(active.scenarioId)}>{active.name}</a></p>
        {original ? <p>{original.month}の現金残高　採用時 {formatYen(original.cash)} ／ 最新 {sameMonth ? formatYen(sameMonth.cash) : '未試算'}</p> : null}
        {original ? <p>{original.month}の純資産　採用時 {formatYen(original.net)} ／ 最新 {sameMonth ? formatYen(sameMonth.net) : '未試算'}</p> : null}
        {!sameMonth ? <p className="muted">{latest?.uncalculated ?? '同じ年月の最新試算はありません。'}</p> : null}
        <p className="muted">見直しの目安　{shiftMonth(active.adoptedAt.slice(0, 7), 12)}、または生活の条件が変わったとき</p>
        <a className="underline" href="#/history">採用記録と判断を見直す</a>
      </> : <p>試したシナリオをメインプランとして採用すると、判断の理由と採用時点の条件を振り返れます。</p>}
      {candidate && !reviewed ? <div><Button onClick={() => setReviewed(candidate.token)}>
        {active?.scenarioId === scenarioId ? '最新の条件で採用し直す' : '選択中の案の採用を確認'}
      </Button></div> : null}
      {candidate && reviewed ? <div className="grid gap-2 rounded-lg border border-[var(--line)] p-3">
        <PlanDetails entry={candidate.candidate} />
        <Field label="採用理由・見直すきっかけ（任意）">
          <textarea className="field" value={reason} rows={2} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {candidate.token !== reviewed ? <p>条件が変わりました。確認をやり直してください。</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button tone="primary" disabled={busy || candidate.token !== reviewed} onClick={() => { void save() }}>メインプランに採用</Button>
          <Button disabled={busy} onClick={() => setReviewed(null)}>閉じる</Button>
        </div>
      </div> : null}
    </div>
  </Card>
}

export function PlanDetails({ entry }: { entry: Pick<PlanSnapshot, 'name' | 'basis' | 'parts' | 'points' | 'uncalculated'> }) {
  const end = entry.points.at(-1)
  const money = (value: number | null) => value === null ? '未確認' : formatYen(value)
  return <div className="grid gap-1 text-sm">
    <p className="break-words font-medium">{entry.name}　基準月 {entry.basis.month}</p>
    <p>{entry.basis.source}　手取り {money(entry.basis.income)} ／ 生活費 {money(entry.basis.living)} ／ 積立 {money(entry.basis.investment)} ／ 年利 {entry.basis.expectedReturnBps / 100}%</p>
    {end ? <p>{end.month}月末　現金 {formatYen(end.cash)} ／ 純資産 {formatYen(end.net)}</p> : <p>未試算　{entry.uncalculated}</p>}
    {entry.parts.length ? <ul>{entry.parts.map((part) => <li key={part.id} className="break-words">{part.decisionId
      ? <a className="underline" href={`#/history?decision=${encodeURIComponent(part.decisionId)}`}>{part.title}の判断</a> : part.title}{part.conditions.map((condition, index) => <p key={index} className="muted whitespace-pre-wrap">{condition}</p>)}</li>)}</ul> : null}
  </div>
}
