import { useEffect, useRef, useState } from 'react'
import type { DecisionRecord } from '../domain/decision.ts'
import { decisionImpact } from '../domain/decisionImpact.ts'
import { formatSignedYen, formatYen } from '../domain/money.ts'
import { shiftMonth } from '../domain/months.ts'
import { availableScenarios, BASE_SCENARIO, BASE_SCENARIO_NAME, scenarioPath } from '../domain/scenarios.ts'
import type { AppData } from '../domain/types.ts'
import { projectDecision, scenarioReference } from '../engine/decisionPreview.ts'
import { HORIZONS, type HorizonYears, type PlanPoint } from '../engine/plan.ts'
import { SIMULATION_OMISSIONS } from '../engine/simulate.ts'
import { PlanChart } from './Charts.tsx'
import { ComparisonView } from './DecisionFlow.tsx'
import { PartApproval } from './PartApproval.tsx'
import { Card, Field } from './ui.tsx'

const CHART_LABELS = ['現在のシナリオ', '変更候補を加えた試算'] as const

export function DecisionPreviewPage({ data, decision, preferred }: { data: AppData; decision: DecisionRecord; preferred?: string }) {
  const choices = availableScenarios(data)
  const [variant, setVariant] = useState(() => choices.some(({ id }) => id === preferred) ? preferred! : BASE_SCENARIO)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [oneTime, setOneTime] = useState('')
  const [years, setYears] = useState<HorizonYears>(10)
  const [confirmed, setConfirmed] = useState(false)
  const [metric, setMetric] = useState<'net' | 'cash'>('cash')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { window.scrollTo(0, 0); heading.current?.focus({ preventScroll: true }) }, [])

  const impact = decisionImpact(decision)
  if (!impact) return <p>この判断のプレビューは未対応です。</p>
  const reference = scenarioReference(data, variant)
  const startMonth = start || reference.suggestedStart
  const oneTimeMonth = oneTime || reference.suggestedStart
  const lastMonth = shiftMonth(reference.month, years * 12)
  const projection = projectDecision(data, reference, impact, { start: startMonth, end, oneTimeMonth, years }, confirmed)
  const time = impact.time
  const timeLabel = (value: number | null) => value === null ? '未確認' : `${value}${time?.unit ?? ''}`
  const displayMoney = (value: number | null) => value === null ? '未確認' : formatYen(value)
  const hasOneTime = impact.flows.some(({ frequency }) => frequency === 'once')
  const hasChange = impact.flows.some(({ change }) => change !== null && change !== 0)

  return (
    <div className="grid gap-3 pb-8">
      <header>
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold">将来への影響</h2>
        <p className="mt-2 text-sm">ここでは反映前後を比較できます。確認して承認した部品だけが修正案に保存されます。</p>
      </header>
      <Card title="決定時点の記録">
        <p className="font-medium break-words">{decision.comparison.title} ／ {impact.option.title}</p>
        <p className="my-2 text-sm muted">
          {new Date(decision.recordedAt).toLocaleString('ja-JP')}{decision.previousId ? ' · 再検討で保存した判断' : ' · 保存した判断'}
        </p>
        <details className="grid gap-2">
          <summary className="cursor-pointer text-sm">決定時の比較・希望・前提を見る</summary>
          <div className="mt-3"><ComparisonView comparison={decision.comparison} /></div>
        </details>
      </Card>
      <Card title="現在のシナリオの条件">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="比較するシナリオ">
            <select className="select" value={reference.scenarioId ?? BASE_SCENARIO} onChange={(event) => {
              setVariant(event.currentTarget.value)
              setConfirmed(false)
            }}>
              <option value={BASE_SCENARIO}>{BASE_SCENARIO_NAME}</option>
              {choices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </Field>
          <Field label="見る年数">
            <select className="select" value={years} onChange={(event) => setYears(Number(event.currentTarget.value) as HorizonYears)}>
              {HORIZONS.map((year) => <option key={year} value={year}>{year}年</option>)}
            </select>
          </Field>
        </div>
        <p className="my-3 text-sm muted">
          起点 {reference.month}。収支の参照元は{reference.source}です。
          {reference.sourceIncludesSuggestions ? '確認前の明細候補を含みます。' : ''}
          {reference.usesRevision ? '生活費・積立・利回りは保存済み修正案の値です。' : ''}
          残高は現在登録されている資産から取得します。
        </p>
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {[
            ['開始時の現金残高', displayMoney(reference.cash)], ['毎月の手取り', displayMoney(reference.income)],
            ['毎月の生活費', displayMoney(reference.living)], ['毎月の積立', displayMoney(reference.investment)],
            ['想定利回り', `年 ${reference.expectedReturnBps / 100}%`],
            ...(impact.recordedIncome === null ? [] : [['決定時の手取り', displayMoney(impact.recordedIncome)]]),
            ...(impact.recordedHousingCost === null ? [] : [['決定時の住居・関連生活費', displayMoney(impact.recordedHousingCost)]]),
          ].map(([label, value]) => <div key={label}><dt className="muted">{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </Card>
      <Card title="計画への反映候補">
        {impact.flows.length ? (
          <>
            <ul className="grid gap-2 text-sm">
              {impact.flows.map((flow) => (
                <li key={flow.label} className="rounded-lg border border-[var(--line)] p-2">
                  {flow.frequency === 'once' ? '一時' : '毎月'}の{flow.direction === 'income' ? '収入' : '支出'}　{flow.label}　
                  <strong>{flow.change === null ? '未確認' : flow.frequency === 'once' ? formatYen(flow.change) : formatSignedYen(flow.change)}</strong>
                </li>
              ))}
            </ul>
            <p className="my-3 text-sm muted">時期はこの試算用の仮定です。終了月を設定した場合、その月まで毎月の変更を適用します。</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="継続分の開始月"><input className="field min-w-0" type="month" min={reference.earliest} max={lastMonth} value={startMonth} onChange={(event) => setStart(event.currentTarget.value)} /></Field>
              <Field label="継続分の終了月（任意）"><input className="field min-w-0" type="month" min={startMonth} value={end} onChange={(event) => setEnd(event.currentTarget.value)} /></Field>
              {hasOneTime ? <Field label="一時費用の発生月"><input className="field min-w-0" type="month" min={reference.earliest} max={lastMonth} value={oneTimeMonth} onChange={(event) => setOneTime(event.currentTarget.value)} /></Field> : null}
            </div>
            {hasChange ? (
              <label className="mt-3 flex items-start gap-2 text-sm">
                <input className="mt-1" type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.currentTarget.checked)} />
                選んだシナリオにこの変更はまだ含まれておらず、費用や収入の比較範囲が同じと仮定して試算する
              </label>
            ) : null}
          </>
        ) : <p className="text-sm">現状維持を選んだため、追加の収支変更はありません。</p>}
        <dl className="mt-3 grid gap-2 text-sm">
          <div><dt className="muted">時間</dt><dd>{time ? `${timeLabel(time.before)} → ${timeLabel(time.after)}${time.before !== null && time.after !== null ? `（差 ${time.after - time.before}${time.unit}）` : ''}` : '未確認'}</dd></div>
          <div><dt className="muted">価値観・経験</dt><dd className="whitespace-pre-wrap break-words">{impact.option.axes.values} ／ {impact.option.axes.experience}</dd></div>
        </dl>
      </Card>
      <Card title="将来の現金残高と純資産">
        {'reason' in projection ? (
          <p className="text-sm" role="status">未試算。{projection.reason}</p>
        ) : (
          <>
            <Field label="グラフの表示">
              <select className="select" value={metric} onChange={(event) => setMetric(event.currentTarget.value === 'net' ? 'net' : 'cash')}>
                <option value="cash">現金残高</option><option value="net">純資産</option>
              </select>
            </Field>
            <PlanChart original={annualPoints(projection.original)} adjusted={annualPoints(projection.adjusted)} metric={metric} labels={CHART_LABELS} dashed />
            <p className="my-2 text-xs muted">計算は月ごとに行います。グラフは起点と年ごとの残高です。</p>
            <p className="mb-2 text-sm">資金不足の月数　{projection.original.filter(({ cash }) => cash < 0).length} → {projection.adjusted.filter(({ cash }) => cash < 0).length}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {[...new Set([
                ...(impact.flows.length ? [startMonth, ...(hasOneTime ? [oneTimeMonth] : []), ...(end && end <= lastMonth ? [end] : [])] : []),
                lastMonth,
              ])].sort().map((month) => {
                const baseline = projection.original.find((point) => point.month === month)
                const adjusted = projection.adjusted.find((point) => point.month === month)
                if (!baseline || !adjusted) return null
                return <div className="rounded-lg border border-[var(--line)] p-2 text-sm" key={month}>
                  <p className="mb-1 font-semibold">{month} 月末</p>
                  <p>現金残高　{formatYen(baseline.cash)} → {formatYen(adjusted.cash)}（{formatSignedYen(adjusted.cash - baseline.cash)}）</p>
                  <p>純資産　{formatYen(baseline.net)} → {formatYen(adjusted.net)}（{formatSignedYen(adjusted.net - baseline.net)}）</p>
                </div>
              })}
            </div>
          </>
        )}
      </Card>
      <Card title="未確認事項と試算の範囲">
        <ul className="grid gap-1 text-sm">
          {impact.dependencies.map(({ question, answer }) => (
            <li className="break-words" key={question}>{question} {answer.trim() || '未確認'}</li>
          ))}
        </ul>
        {impact.unresolvedCondition ? <p className="mt-2 text-sm whitespace-pre-wrap break-words">選んだ案の未確認事項　{impact.unresolvedCondition}</p> : null}
        <p className="mt-3 text-sm muted">費用・手取りの差は現金だけに加えます。マイナスの現金は資金不足を表します。住宅購入・売却・借入、資産の自動売却、時間や生活への波及効果は未試算です。</p>
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer">既存シミュレーションの計算上の制約</summary>
          <ul className="mt-2 list-disc pl-5">{SIMULATION_OMISSIONS.map((item) => <li key={item}>{item}</li>)}</ul>
        </details>
      </Card>
      <PartApproval key={reference.scenarioId ?? BASE_SCENARIO} data={data} decisionId={decision.id}
        period={{ start: startMonth, end, oneTimeMonth, years }}
        confirmed={confirmed} hasScenarios={choices.length > 0} scenarioId={reference.scenarioId} />
      <div className="flex flex-wrap gap-2">
        <a className="btn" href="#/history">履歴へ戻る</a>
        <a className="btn" href={reference.scenarioId ? scenarioPath(reference.scenarioId) : '#/scenario'}>シナリオを開く</a>
      </div>
    </div>
  )
}

function annualPoints(points: PlanPoint[]) {
  return points.filter((_, index) => index % 12 === 0)
}
