import { useState, type FormEvent } from 'react'
import { currentMonth, latestMonth } from '../domain/months.ts'
import { forecastParts, cashChangesOf } from '../domain/scenarioParts.ts'
import { availableScenarios, BASE_SCENARIO, BASE_SCENARIO_NAME, scenarioPath } from '../domain/scenarios.ts'
import { scenarioReference } from '../engine/decisionPreview.ts'
import { scheduledCashChanges } from '../engine/scenarioProjection.ts'
import { SIMULATION_OMISSIONS, simulate } from '../engine/simulate.ts'
import { HORIZONS, PLAN_SCENARIO_ID, baselineFlows, type HorizonYears } from '../engine/plan.ts'
import type { Scenario } from '../domain/types.ts'
import { useStore } from '../state/store.tsx'
import { PlanChart } from './Charts.tsx'
import { MainPlan } from './MainPlan.tsx'
import { LifeEvents } from './LifeEvents.tsx'
import { ScenarioParts } from './ScenarioParts.tsx'
import { ScenarioCombination } from './ScenarioCombination.tsx'
import { ScenarioComparison } from './ScenarioComparison.tsx'
import { Button, Card, Field, Money, Notice } from './ui.tsx'

type Form = { kind: 'create' | 'edit' | 'copy'; name: string; description: string; id: string }

export function ScenarioPage({ selectedId }: { selectedId?: string }) {
  const store = useStore()
  const [timelineRequest, setTimelineRequest] = useState<{ month: string }>()
  const [form, setForm] = useState<Form | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const data = store.data
  if (!data) return null
  const available = availableScenarios(data)
  const defaultId = data.planSnapshots[0]?.scenarioId ?? PLAN_SCENARIO_ID
  const selected = selectedId === BASE_SCENARIO ? undefined
    : available.find(({ id }) => id === (selectedId ?? defaultId)) ?? (selectedId ? undefined : available[0])
  const currentId = selected?.id ?? BASE_SCENARIO
  const archived = data.scenarios.filter(({ archivedAt }) => Boolean(archivedAt))
  const source = data.scenarios.find(({ id }) => id === selected?.copiedFromId)

  const open = (kind: Form['kind'], item?: Scenario) => {
    setNotice('')
    setForm({
      kind, id: item?.id ?? '',
      name: item ? kind === 'copy' ? `${item.name.slice(0, 74)}のコピー` : item.name : '',
      description: item?.description ?? '',
    })
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!form) return
    const result = store.editScenario(form)
    if ('error' in result) { setNotice(result.error); return }
    setForm(null)
    setNotice(form.kind === 'copy' ? 'シナリオを複製しました。' : 'シナリオを保存しました。')
    window.location.hash = scenarioPath(result.id)
  }
  return (
    <div className="grid gap-3">
      {notice ? <Notice>{notice}</Notice> : null}
      <Card title="マイシナリオ">
        <p className="mb-3 text-sm muted">現状の基準は最新の共通データから計算します。保存済みの案には、それぞれの条件と部品を持たせられます。</p>
        <Field label="表示するシナリオ">
          <select className="select" value={currentId} onChange={(event) => {
            setForm(null); setNotice(''); setPending(null); setTimelineRequest(undefined)
            window.location.hash = scenarioPath(event.currentTarget.value)
          }}>
            <option value={BASE_SCENARIO}>{BASE_SCENARIO_NAME}</option>
            {available.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </Field>
        {selected ? <div className="mt-3 grid gap-1 text-sm">
          {selected.description ? <p className="whitespace-pre-wrap break-words">{selected.description}</p> : null}
          {source ? <p className="muted break-words">複製元　{source.name}</p> : null}
        </div> : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button tone="primary" onClick={() => open('create')}>新規シナリオ</Button>
          {selected ? <>
            <Button onClick={() => open('edit', selected)}>名称・説明を編集</Button>
            <Button onClick={() => open('copy', selected)}>シナリオを複製</Button>
            <Button onClick={() => setPending(selected.id)}>一覧から外す</Button>
          </> : null}
        </div>
        {pending && selected?.id === pending ? <div className="mt-3 grid gap-2">
          <p className="text-sm">このシナリオを比較・反映先の一覧から外します。記録は「一覧から外したシナリオ」に残ります。</p>
          <div className="flex flex-wrap gap-2">
            <Button tone="primary" onClick={() => {
              const result = store.editScenario({ kind: 'archive', id: pending })
              if ('error' in result) { setNotice(result.error); return }
              setPending(null)
              setForm(null)
              window.location.hash = scenarioPath(BASE_SCENARIO)
            }}>確認して一覧から外す</Button>
            <Button onClick={() => setPending(null)}>やめる</Button>
          </div>
        </div> : null}
        {form ? <form className="mt-3 grid gap-3" onSubmit={submit}>
          <Field label="シナリオ名"><input className="field" required maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.currentTarget.value })} /></Field>
          <Field label="説明（任意）"><textarea className="field" rows={2} maxLength={600} value={form.description} onChange={(event) => setForm({ ...form, description: event.currentTarget.value })} /></Field>
          {form.kind === 'copy' ? <p className="text-sm muted">有効な部品を引き継ぎます。複製後の変更はこのコピーにだけ反映されます。</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" tone="primary">{form.kind === 'copy' ? '複製を保存' : 'シナリオを保存'}</Button>
            <Button onClick={() => setForm(null)}>やめる</Button>
          </div>
        </form> : null}
        {archived.length ? <details className="mt-3 text-sm">
          <summary className="cursor-pointer">一覧から外したシナリオ</summary>
          <ul className="mt-2 grid gap-2">{archived.map(({ id, name }) => <li key={id} className="flex flex-wrap items-center gap-2">
            <span className="break-all">{name}</span>
            <Button onClick={() => {
              const result = store.editScenario({ kind: 'restore', id })
              if ('error' in result) { setNotice(result.error); return }
              window.location.hash = scenarioPath(id)
              setNotice('シナリオを一覧に戻しました。')
            }}>一覧に戻す</Button>
          </li>)}</ul>
        </details> : null}
      </Card>
      <MainPlan key={`main-${currentId}`} scenarioId={selected?.id} />
      <ScenarioComparison key={`comparison-${currentId}`} data={data} scenarios={available} selectedId={currentId}
        addEvent={(month) => { setTimelineRequest({ month }); document.getElementById('life-events')?.focus() }} />
      {selected ? <ScenarioCombination key={`combination-${currentId}`} scenarioId={currentId} /> : null}
      <LifeEvents key={`events-${currentId}`} scenarioId={selected?.id} timelineRequest={timelineRequest} />
      <details className="card p-4"><summary className="cursor-pointer text-sm font-semibold">試算の前提と承認済み部品</summary>
        <div className="mt-3"><ScenarioForecast key={`forecast-${currentId}`} scenario={selected} /></div>
      </details>
    </div>
  )
}

function ScenarioForecast({ scenario }: { scenario?: Scenario }) {
  const store = useStore()
  const data = store.data
  const baseline = baselineFlows(data?.templates ?? [], data?.items ?? [])
  const saved = scenario?.revision ?? null
  const [living, setLiving] = useState(saved?.living ?? baseline.living)
  const [investment, setInvestment] = useState(saved?.investment ?? baseline.investment)
  const [returnBps, setReturnBps] = useState(saved?.assumptions.expectedReturnBps ?? 0)
  const [horizon, setHorizon] = useState<HorizonYears>(10)
  const [notice, setNotice] = useState('')
  if (!data) return null
  const month = latestMonth(data.items.map((item) => item.month), currentMonth())
  const shared = {
    asOfMonth: month,
    assets: data.assets,
    income: baseline.income,
    horizonYears: horizon,
  }
  const original = simulate({
    ...shared,
    living: baseline.living,
    investment: baseline.investment,
    assumptions: { expectedReturnBps: 0, inflationBps: 0 },
  })
  const parts = scenario ? data.appliedParts.filter(({ scenarioId }) => scenarioId === scenario.id) : []
  const approved = scenario ? cashChangesOf(forecastParts(data, scenario.id)) : []
  const reference = scenarioReference(data, scenario?.id ?? BASE_SCENARIO)
  const baseReference = scenarioReference(data, BASE_SCENARIO)
  const baseReady = [baseReference.income, baseReference.cash, baseReference.living, baseReference.investment].every((value) => value !== null)
  const schedule = [reference.income, reference.cash, reference.living, reference.investment].some((value) => value === null)
    ? { reason: '手取り・現金残高・生活費・積立のいずれかが未確認です。' }
    : scheduledCashChanges(month, horizon * 12, { income: baseline.income, living, targets: reference.targets, templateLiving: reference.templateLiving }, approved)
  const adjusted = 'reason' in schedule ? null : simulate({
    ...shared,
    living,
    investment,
    assumptions: { expectedReturnBps: returnBps, inflationBps: 0 },
    cashChanges: schedule.cashChanges,
  })
  const moneyMax = Math.max(1_000_000, baseline.living, baseline.investment, living, investment)
  const originalEnd = original.points.at(-1)
  const adjustedEnd = adjusted?.points.at(-1)
  const save = () => {
    const error = store.savePlanRevision({ living, investment, expectedReturnBps: returnBps }, scenario?.id)
    setNotice(error ?? '修正案を残しました。当初計画と通常月はそのままです')
  }
  return (
    <div className="grid gap-3 pb-20">
      {notice ? <Notice>{notice}</Notice> : null}
      <Card title="今後の純資産">
        {!scenario ? <p className="text-sm">現状の基準です。下の比較画面で、最新の共通データから予測を確認できます。</p> : baseReady && original.implemented && adjusted?.implemented ? (
          <PlanChart original={original.points} adjusted={adjusted.points} labels={[BASE_SCENARIO_NAME, scenario.name]} />
        ) : (
          <p className="text-sm">未試算。{'reason' in schedule ? schedule.reason : original.reason || adjusted?.reason || '基準の収支に未確認の項目があります。'}</p>
        )}
        {scenario ? <><div className="mt-3 grid gap-2 sm:grid-cols-2">
          <p className="text-sm">現状の基準の{horizon}年後 <span className="num font-semibold">{baseReady && originalEnd ? <Money value={originalEnd.net} /> : '未試算'}</span></p>
          <p className="text-sm">調整後の{horizon}年後 <span className="num font-semibold">{adjustedEnd ? <Money value={adjustedEnd.net} /> : '未試算'}</span></p>
        </div>
        <p className="mt-2 text-sm muted">
          資金不足は、現状の基準 {baseReady && original.implemented ? `${original.shortfallMonths} か月` : '未試算'}、調整後 {adjusted?.implemented ? `${adjusted.shortfallMonths} か月` : '未試算'}です。不足の月も、投資は売ったことにしていません。
        </p>
        {approved.length ? <p className="mt-2 text-sm muted">調整後には反映済みの収支部品を含みます。起点より前の予定額は今回の試算に重ねません。</p> : null}
        </> : null}
      </Card>
      {scenario ? <><Card title="当初計画から調整">
        <p className="text-sm">
          手取りは毎月 <Money value={baseline.income} /> のままです。{sourceText(baseline.source)}
        </p>
        <div className="mt-3 grid gap-4">
          <Field label={`想定利回り 年${(returnBps / 100).toFixed(1)}%`}>
            <input
              className="range"
              type="range"
              min={0}
              max={Math.max(1000, returnBps)}
              step={10}
              value={returnBps}
              onChange={(event) => setReturnBps(Number(event.target.value))}
            />
          </Field>
          <Field label={`毎月の積立 ${investment.toLocaleString('ja-JP')}円`}>
            <input
              className="range"
              type="range"
              min={0}
              max={moneyMax}
              step={1000}
              value={investment}
              onChange={(event) => setInvestment(Number(event.target.value))}
            />
          </Field>
          <Field label={`生活費 ${living.toLocaleString('ja-JP')}円`}>
            <input
              className="range"
              type="range"
              min={0}
              max={moneyMax}
              step={1000}
              value={living}
              onChange={(event) => setLiving(Number(event.target.value))}
            />
          </Field>
          <Field label="見る年数">
            <select className="select" value={horizon} onChange={(event) => setHorizon(Number(event.target.value) as HorizonYears)}>
              {HORIZONS.map((years) => <option key={years} value={years}>{years}年</option>)}
            </select>
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button tone="primary" onClick={save}>修正案として残す</Button>
          <Button onClick={() => {
            setLiving(baseline.living)
            setInvestment(baseline.investment)
            setReturnBps(0)
          }}>スライダーを当初計画に戻す</Button>
        </div>
        <p className="mt-3 text-sm muted">
          動かすのは調整後だけです。残すまで通常月は変わりません。当初計画の利回りは 0% です。利回りは投資と制限付き資産にだけ掛け、現金・自宅・負債には掛けません。月の利回りは年率を12で割った比例です。
        </p>
        {saved ? (
          <p className="mt-2 text-sm muted">
            残している修正案は、利回り 年{(saved.assumptions.expectedReturnBps / 100).toFixed(1)}%、生活費 {saved.living.toLocaleString('ja-JP')}円、積立 {saved.investment.toLocaleString('ja-JP')}円です。
          </p>
        ) : null}
      </Card>
      <ScenarioParts parts={parts} scenarioId={scenario.id} /></> : null}
      <Card title="この試算に入っていないもの">
        <ul className="grid list-disc gap-1 pl-5 text-sm">
          {SIMULATION_OMISSIONS.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <p className="mt-3 text-sm muted">部品の追加、生年、目標に達する月は、このスライダーのあとです。</p>
      </Card>
    </div>
  )
}

function sourceText(source: 'template' | 'month' | 'empty'): string {
  if (source === 'template') return '生活費と積立の当初は、通常月テンプレートです。'
  if (source === 'month') return '通常月が無いので、いちばん新しい月の明細を当初にしています。'
  return '収支が無いので、生活費と積立の当初は 0 円です。'
}
