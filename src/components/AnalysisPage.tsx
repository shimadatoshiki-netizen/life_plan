import { useState } from 'react'
import { emergencyMonths, totals } from '../domain/aggregate.ts'
import { summarizeMonth } from '../domain/cashflow.ts'
import { CATEGORY_LABEL } from '../domain/labels.ts'
import { formatMonths, formatSignedYen, formatYen } from '../domain/money.ts'
import { currentMonth, latestMonth } from '../domain/months.ts'
import { fixedShare, largestCategory, planGaps } from '../domain/review.ts'
import { PLAN_SCENARIO_ID, baselineFlows } from '../engine/plan.ts'
import { simulate } from '../engine/simulate.ts'
import { useStore } from '../state/store.tsx'
import { Button, Card, Money, Notice } from './ui.tsx'

const later = [
  '目標との差',
  '収入が減ったときの耐性',
  '相場が下がったときの耐性',
  '現金を増やす',
  '将来の出費の時期をずらす',
  '収入を増やす',
  '資産配分を変える',
]

export function AnalysisPage() {
  const store = useStore()
  const data = store.data
  const baseline = baselineFlows(data?.templates ?? [], data?.items ?? [])
  const saved = data?.scenarios.find((scenario) => scenario.id === PLAN_SCENARIO_ID)?.revision ?? null
  const [notice, setNotice] = useState('')
  if (!data) return null
  const month = latestMonth(data.items.map((item) => item.month), currentMonth())
  const figure = totals(data.assets)
  const summary = summarizeMonth(data.items, month)
  const reserve = emergencyMonths(figure.liquid, summary.living)
  const share = fixedShare(data.items, month)
  const top = largestCategory(data)
  const gaps = planGaps(data, baseline)
  const latestGap = gaps.find((gap) => gap.month === month) ?? null
  const differed = gaps.filter((gap) => gap.incomeGap !== 0 || gap.livingGap !== 0 || gap.investmentGap !== 0)
  const living = saved?.living ?? baseline.living
  const investment = saved?.investment ?? baseline.investment
  const returnBps = saved?.assumptions.expectedReturnBps ?? 0
  const original = simulate({
    asOfMonth: month,
    assets: data.assets,
    income: baseline.income,
    living: baseline.living,
    investment: baseline.investment,
    assumptions: { expectedReturnBps: 0, inflationBps: 0 },
    horizonYears: 10,
  })
  const revision = saved
    ? simulate({
      asOfMonth: month,
      assets: data.assets,
      income: baseline.income,
      living: saved.living,
      investment: saved.investment,
      assumptions: { expectedReturnBps: saved.assumptions.expectedReturnBps, inflationBps: 0 },
      horizonYears: 10,
    })
    : null
  const apply = (kind: 'living' | 'investment') => {
    const error = store.savePlanRevision({
      living: kind === 'living' ? Math.max(0, living - 10_000) : living,
      investment: kind === 'investment' ? investment + 10_000 : investment,
      expectedReturnBps: returnBps,
    })
    setNotice(error ?? '修正案だけを変えました。収支の実績と通常月はそのままです。')
  }
  return (
    <div className="grid gap-3">
      {notice ? <Notice>{notice}</Notice> : null}
      <Card title="記録から分かること">
        <p className="text-sm">点数や判定はありません。生活防衛資金の月数は、ホームと同じ計算です。</p>
        <dl className="mt-3 grid gap-3 text-sm">
          <div>
            <dt className="muted">生活防衛資金</dt>
            <dd className="num text-lg font-semibold">{formatMonths(reserve)}</dd>
            <dd className="text-xs muted">{month} の生活費 {formatYen(summary.living)} に対して、すぐ使える資産 {formatYen(figure.liquid)} です。</dd>
          </div>
          <div>
            <dt className="muted">固定費と変動費</dt>
            <dd>
              {share
                ? <>固定費 <Money value={share.fixed} />、変動費 <Money value={share.variable} />。生活費のうち固定費は {(share.ratio * 100).toFixed(1)}% です。</>
                : 'この月の生活費がないため、割合は出せません。'}
            </dd>
          </div>
          <div>
            <dt className="muted">資産形成余力</dt>
            <dd>手取りから生活費を引くと {formatSignedYen(summary.formationCapacity)} です。投資・積立は含めていません。</dd>
          </div>
          <div>
            <dt className="muted">資産の内訳</dt>
            <dd>
              {top
                ? <>いちばん大きい種類は {CATEGORY_LABEL[top.key]} で、{formatYen(top.amount)}、総資産の {(top.ratio * 100).toFixed(1)}% です。</>
                : '資産がありません。'}
            </dd>
          </div>
          <div>
            <dt className="muted">資金不足の月数</dt>
            <dd>
              {original.implemented
                ? <>利回り 0% の当初計画では、10年のうち資金不足が {original.shortfallMonths} か月です。</>
                : original.reason}
              {revision?.implemented ? <> 残している修正案では {revision.shortfallMonths} か月です。</> : null}
            </dd>
          </div>
        </dl>
      </Card>
      <Card title="記録した月と通常月">
        <p className="text-sm">
          通常月は手取り <Money value={baseline.income} />、生活費 <Money value={baseline.living} />、積立 <Money value={baseline.investment} /> です。差は記録から引いた額です。
        </p>
        {latestGap ? (
          <p className="mt-2 text-sm">
            直近の {latestGap.month} は、手取り {formatSignedYen(latestGap.incomeGap)}、生活費 {formatSignedYen(latestGap.livingGap)}、積立 {formatSignedYen(latestGap.investmentGap)} です。
          </p>
        ) : <p className="mt-2 text-sm muted">記録した月がありません。</p>}
        {differed.length === 0 ? <p className="mt-2 text-sm muted">記録した月は、通常月と同じです。</p> : (
          <ul className="mt-3 grid gap-2 text-sm">
            {differed.map((gap) => (
              <li key={gap.month}>
                {gap.month} は、手取り {formatSignedYen(gap.incomeGap)}、生活費 {formatSignedYen(gap.livingGap)}、積立 {formatSignedYen(gap.investmentGap)}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="修正案に足す">
        <p className="text-sm">
          ボタンはシナリオの生活費か積立を、いまの修正案から1万円動かします。修正案がなければ通常月からです。収支の実績と通常月は書き換えません。もう一度押すと、さらに1万円動きます。
        </p>
        <p className="mt-2 text-sm">
          いまの修正案は、生活費 <Money value={living} />、積立 <Money value={investment} />、利回り 年{(returnBps / 100).toFixed(1)}% です。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => apply('living')}>生活費を月1万円減らす</Button>
          <Button onClick={() => apply('investment')}>積立を月1万円増やす</Button>
          <a className="btn" href="#/scenario">シナリオで推移を見る</a>
        </div>
      </Card>
      <Card title="まだ出さないもの">
        <ul className="grid gap-2 text-sm">
          {later.map((item) => (
            <li key={item} className="flex items-center justify-between gap-3">
              <span>{item}</span>
              <span className="badge">未実装</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
