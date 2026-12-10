import { useState } from 'react'
import { currentMonth, latestMonth } from '../domain/months.ts'
import { SIMULATION_OMISSIONS, simulate } from '../engine/simulate.ts'
import { HORIZONS, PLAN_SCENARIO_ID, baselineFlows, type HorizonYears } from '../engine/plan.ts'
import { useStore } from '../state/store.tsx'
import { PlanChart } from './Charts.tsx'
import { Button, Card, Field, Money, Notice } from './ui.tsx'

export function ScenarioPage() {
  const store = useStore()
  const data = store.data
  const baseline = baselineFlows(data?.templates ?? [], data?.items ?? [])
  const saved = data?.scenarios.find((scenario) => scenario.id === PLAN_SCENARIO_ID)?.revision ?? null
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
  const adjusted = simulate({
    ...shared,
    living,
    investment,
    assumptions: { expectedReturnBps: returnBps, inflationBps: 0 },
  })
  const moneyMax = Math.max(1_000_000, baseline.living, baseline.investment, living, investment)
  const originalEnd = original.points.at(-1)
  const adjustedEnd = adjusted.points.at(-1)
  const save = () => {
    const error = store.savePlanRevision({ living, investment, expectedReturnBps: returnBps })
    setNotice(error ?? '修正案を残しました。当初計画と通常月はそのままです')
  }
  return (
    <div className="grid gap-3 pb-20">
      {notice ? <Notice>{notice}</Notice> : null}
      <Card title="今後の純資産">
        {original.implemented && adjusted.implemented ? (
          <PlanChart original={original.points} adjusted={adjusted.points} />
        ) : (
          <p className="text-sm">{original.reason || adjusted.reason}</p>
        )}
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <p className="text-sm">当初計画の{horizon}年後 <span className="num font-semibold"><Money value={originalEnd?.net ?? 0} /></span></p>
          <p className="text-sm">調整後の{horizon}年後 <span className="num font-semibold"><Money value={adjustedEnd?.net ?? 0} /></span></p>
        </div>
        <p className="mt-2 text-sm muted">
          資金不足は、当初計画 {original.shortfallMonths} か月、調整後 {adjusted.shortfallMonths} か月です。不足の月も、投資は売ったことにしていません。
        </p>
      </Card>
      <Card title="当初計画から調整">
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
