import { useState } from 'react'
import { monthSeries } from '../domain/aggregate.ts'
import { summarizeMonth } from '../domain/cashflow.ts'
import { formatSignedYen, formatYen } from '../domain/money.ts'
import { isMonth, shiftMonth } from '../domain/months.ts'
import { effectiveChanges, isOneTimeChange } from '../domain/scenarioParts.ts'
import { BASE_SCENARIO, BASE_SCENARIO_NAME } from '../domain/scenarios.ts'
import type { AppData, Scenario } from '../domain/types.ts'
import { forecastScenario } from '../engine/scenarioComparison.ts'
import { HORIZONS, type HorizonYears } from '../engine/plan.ts'
import { SIMULATION_OMISSIONS } from '../engine/simulate.ts'
import { Button, Card, Field } from './ui.tsx'

const COLORS = ['var(--fixed)', 'var(--accent)', '#a86d39']
const DASHES = [undefined, '8 4', '2 4', '3 4']

export function ScenarioComparison({ data, scenarios, selectedId, addEvent }: {
  data: AppData
  scenarios: Scenario[]
  selectedId: string; addEvent: (month: string) => void
}) {
  const [chosen, setChosen] = useState(() => selectedId === BASE_SCENARIO
    ? [BASE_SCENARIO, ...scenarios.slice(0, 1).map(({ id }) => id)] : [BASE_SCENARIO, selectedId])
  const [years, setYears] = useState<HorizonYears>(10)
  const [metric, setMetric] = useState<'net' | 'cash'>('cash')
  const [month, setMonth] = useState('')
  const [scale, setScale] = useState<'month' | 'year' | 'multi'>('multi')
  const choices = [{ id: BASE_SCENARIO, name: BASE_SCENARIO_NAME }, ...scenarios]
  const visible = choices.filter(({ id }) => chosen.includes(id))
  const now = new Date()
  const series = visible.map((choice) => ({ ...choice, ...forecastScenario(data, choice.id, years, now) }))
  const origin = series[0]?.reference.month
  const first = origin ? shiftMonth(origin, 1) : ''
  const last = origin ? shiftMonth(origin, years * 12) : ''
  const actual = monthSeries(data.snapshots)
  const actualMonths = [...actual.map((point) => point.month), ...data.items.filter(({ status }) => status === 'confirmed').map(({ month }) => month)].sort()
  const earliest = actualMonths[0] && actualMonths[0] < first ? actualMonths[0] : first
  const focus = isMonth(month) && month >= earliest && month <= last ? month : first
  const actualMonth = actual.find((point) => point.month === focus)
  const confirmed = data.items.filter(({ status, month }) => status === 'confirmed' && month === focus)
  const summary = summarizeMonth(confirmed, focus)
  const actualScope = scale === 'month' ? [shiftMonth(focus, -1), shiftMonth(focus, 1)] : [`${focus.slice(0, 4)}-01`, `${focus.slice(0, 4)}-12`]
  const bounds = scale === 'multi' ? [earliest, last] : actualScope
  const executionSeries = new Set(data.eventExecutions.map(({ seriesId }) => seriesId))
  const executedHere = data.eventExecutions.filter(({ month }) => month === focus)
  const pending = data.lifeEvents.filter((event) => !event.cancelledAt && !executionSeries.has(event.seriesId)
    && !data.lifeEvents.some(({ previousId }) => previousId === event.id))
  const plannedHere = pending.filter(({ timing, monthly }) => timing.kind === 'month' && (monthly
    ? timing.value <= focus && (monthly.end.kind === 'open' || monthly.end.kind === 'month' && monthly.end.value >= focus)
    : timing.value === focus))
  const undecided = pending.filter(({ timing, monthly }) => timing.kind !== 'month'
    || Boolean(monthly && monthly.end.kind !== 'month' && monthly.end.kind !== 'open'))
  return (
    <Card title="時間軸とシナリオ比較">
      <p className="text-sm muted">同じ最新の共通データ・起点・期間で試算します。各シナリオで保存した前提と有効な部品を適用します。</p>
      <fieldset className="my-3 flex flex-wrap gap-3 text-sm">
        <legend className="mb-2">比較対象（最大3件）</legend>
        {choices.map(({ id, name }) => (
          <label key={id} className="flex max-w-full items-center gap-2 break-words">
            <input type="checkbox" checked={chosen.includes(id)} disabled={visible.length >= 3 && !chosen.includes(id)}
              onChange={(event) => {
                const checked = event.currentTarget.checked
                setChosen((current) => checked ? [...current, id] : current.filter((key) => key !== id))
              }} />
            <span className="min-w-0 break-all">{name}</span>
          </label>
        ))}
      </fieldset>
      {origin ? <>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="比較期間"><select className="select" value={years} onChange={(event) => setYears(Number(event.currentTarget.value) as HorizonYears)}>
            {HORIZONS.map((year) => <option key={year} value={year}>{year}年</option>)}
          </select></Field>
          <Field label="比較グラフ"><select className="select" value={metric} onChange={(event) => setMetric(event.currentTarget.value === 'net' ? 'net' : 'cash')}>
            <option value="cash">現金残高</option><option value="net">純資産</option>
          </select></Field>
          <Field label="収支を見る月"><input className="field min-w-0" type="month" min={earliest} max={last} value={focus} onChange={(event) => setMonth(event.currentTarget.value)} /></Field>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" aria-label="時間軸の表示範囲">
          <Button pressed={scale === 'month'} tone={scale === 'month' ? 'primary' : 'default'} onClick={() => setScale('month')}>月</Button>
          <Button pressed={scale === 'year'} tone={scale === 'year' ? 'primary' : 'default'} onClick={() => setScale('year')}>年</Button>
          <Button pressed={scale === 'multi'} tone={scale === 'multi' ? 'primary' : 'default'} onClick={() => setScale('multi')}>複数年</Button>
          <Button disabled={focus <= earliest} onClick={() => setMonth(shiftMonth(focus, -1))}>前月</Button>
          <Button disabled={focus >= last} onClick={() => setMonth(shiftMonth(focus, 1))}>翌月</Button>
        </div>
        <p className="mt-2 text-sm">共通の起点　{origin}　／　比較終了　{last}</p>
        <ComparisonPlot focus={focus} select={(value) => setMonth(value)} bounds={bounds} selectable={[earliest, last]}
          series={[{ id: 'actual', name: '記録した資産', actual: true, points: actual.map((point) =>
            ({ month: point.month, value: metric === 'cash' ? point.liquid : point.net })) },
            ...series.flatMap((row) => 'points' in row && row.points ? [{ id: row.id, name: row.name + '（予測）', actual: false,
              points: row.points.map((point) => ({ month: point.month, value: point[metric] })) }] : [])]} />
        <div className="my-3 grid gap-2 rounded-lg border border-[var(--line)] p-3 text-sm">
          <h3 className="font-semibold">{focus}の記録と予定</h3>
          <p>{actualMonth ? `記録した資産　現金等 ${formatYen(actualMonth.liquid)} ／ 純資産 ${formatYen(actualMonth.net)}` : 'この月の資産記録はありません。'}</p>
          <p>{confirmed.length ? `確定明細　収入 ${formatYen(summary.income)} ／ 生活費 ${formatYen(summary.living)} ／ 積立 ${formatYen(summary.investment)}` : 'この月の確定収支はありません。'}</p>
          {executedHere.length ? <ul>{executedHere.map((entry) => <li key={entry.seriesId}>
            実行済み　{data.lifeEvents.find(({ id }) => id === entry.eventId)?.title}　{formatYen(entry.amount)}
          </li>)}</ul> : null}
          {plannedHere.length ? <ul>{plannedHere.map((event) => <li key={event.id}><a className="underline" href="#life-events"
            onClick={(e) => { e.preventDefault(); document.getElementById(`event-${event.id}`)?.focus() }}>{event.title}</a>　{event.stage === 'planned' ? '予定' : '検討中'}</li>)}</ul> : null}
          {undecided.length ? <details><summary>時期未確定の予定（{undecided.length}件）</summary>
            <ul>{undecided.map((event) => <li key={event.id}>{event.title}　{event.timing.kind === 'year' ? `${event.timing.value}年` : '適用時期を確認中'}</li>)}</ul>
          </details> : null}
          <div><Button onClick={() => addEvent(focus)}>この月にイベントを追加</Button></div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {series.map((row) => {
            const points = 'points' in row ? row.points : undefined
            const end = points?.at(-1)
            const index = points?.findIndex(({ month: key }) => key === focus) ?? -1
            const monthly = points && index > 0 ? points[index].cash - points[index - 1].cash : null
            const once = row.parts.flatMap((part) => part.mode === 'cash'
              ? effectiveChanges(part).filter((change) => isOneTimeChange(change) && change.start === focus) : [])
            return (
              <section className="min-w-0 rounded-lg border border-[var(--line)] p-3 text-sm" key={row.id}>
                <h3 className="font-semibold break-words">{row.name}</h3>
                {end ? <>
                  <p>{last}の現金残高　{formatYen(end.cash)}</p>
                  <p>{last}の純資産　{formatYen(end.net)}</p>
                  {points?.[index] ? <p>{focus}の予測　現金 {formatYen(points[index].cash)} ／ 純資産 {formatYen(points[index].net)}</p> : null}
                  {points?.find(({ cash }) => cash < 0) ? <p>最初の資金不足　{points.find(({ cash }) => cash < 0)?.month}</p> : <p>表示期間内の資金不足なし</p>}
                  <p>{focus}の現金収支　{monthly === null ? '未試算' : formatSignedYen(monthly)}</p>
                </> : <p>未試算。{'reason' in row ? row.reason : ''}</p>}
                {once.length > 0 ? <ul className="my-2">{once.map((change) => <li key={`${'eventId' in change.source ? 'event-' + change.source.eventId : 'decision-' + change.source.decisionId}-${change.target}`}>
                  {focus} 一時{change.direction === 'income' ? '収入' : '支出'}　{change.label}　{change.change === null ? '未確認' : formatYen(change.change)}
                </li>)}</ul> : null}
                <details className="mt-2">
                  <summary className="cursor-pointer">有効な部品・時間・前提</summary>
                  {row.parts.length ? <ul className="mt-2 grid gap-2">{row.parts.map((part) => <li key={part.id} className="break-words">
                    <strong>{part.title}</strong>　{part.mode === 'note' ? '前提メモ'
                      : effectiveChanges(part).some((change) => change.start <= focus && (change.end === null || focus <= change.end))
                        ? 'この月に適用' : 'この月は適用期間外'}
                    {part.time ? <p>時間 {part.time.before ?? '未確認'} → {part.time.after ?? '未確認'} {part.time.unit}（決定時の比較）</p> : null}
                    {effectiveChanges(part).map((change) => <p key={change.target}>{change.label}　{change.start}{isOneTimeChange(change) ? '' : ` 〜 ${change.end ?? '終了時期未定'}`}</p>)}
                    {part.notes ? <p className="whitespace-pre-wrap">{part.notes}</p> : null}
                  </li>)}</ul> : <p>有効な部品はありません。</p>}
                </details>
              </section>
            )
          })}
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer">比較の計算上の制約</summary>
          <p className="mt-2">現金収支は指定月の現金残高差で、一時収支を含みます。時間は決定時の入力を個別に表示します。生活への波及や時間の合算は未試算です。</p>
          <ul className="my-2 list-disc pl-5">{SIMULATION_OMISSIONS.map((text) => <li key={text}>{text}</li>)}</ul>
        </details>
      </> : <p className="text-sm">比較するシナリオを選んでください。</p>}
    </Card>
  )
}

function ComparisonPlot({ series, bounds, focus, select, selectable }: {
  series: { id: string; name: string; actual: boolean; points: { month: string; value: number }[] }[]
  bounds: string[]; focus: string; select: (month: string) => void; selectable: string[]
}) {
  const indexOf = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5))
  const [start, end] = bounds.map(indexOf)
  const span = Math.max(1, end - start)
  const visible = series.map((entry) => ({ ...entry, points: entry.points.filter(({ month }) => month >= bounds[0] && month <= bounds[1]) }))
  const values = visible.flatMap(({ points }) => points.map(({ value }) => value))
  if (!values.length) return <p className="my-3 text-sm muted">この表示範囲にグラフの値がありません。</p>
  const min = Math.min(0, ...values)
  const max = Math.max(1, ...values)
  const x = (month: string) => 15 + 570 * (indexOf(month) - start) / span
  const y = (value: number) => 165 - 150 * (value - min) / (max - min)
  return <div className="my-3">
    <svg className="h-48 w-full cursor-pointer" viewBox="0 0 600 180" preserveAspectRatio="none" role="img" aria-label="予測と資産記録の時間軸"
      onClick={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect()
        const offset = Math.min(span, Math.max(0, Math.round(((event.clientX - bounds.left) / bounds.width * 600 - 15) / 570 * span)))
        const target = shiftMonth(focus, start - indexOf(focus) + offset)
        if (target >= selectable[0] && target <= selectable[1]) select(target)
      }}>
      <line x1={x(focus)} x2={x(focus)} y1="10" y2="170" stroke="var(--line)" strokeWidth="2" />
      {visible.map(({ id, actual, points }, i) => points.length === 1
        ? <circle key={id} cx={x(points[0].month)} cy={y(points[0].value)} r="3" fill={actual ? 'var(--ink)' : COLORS[(i - 1) % COLORS.length]} />
        : <polyline key={id} fill="none" stroke={actual ? 'var(--ink)' : COLORS[(i - 1) % COLORS.length]}
            strokeDasharray={actual ? undefined : DASHES[i] ?? '6 4'} strokeWidth="3"
            points={points.map((point) => `${x(point.month)},${y(point.value)}`).join(' ')} />)}
    </svg>
    <div className="mb-2 flex justify-between text-xs muted"><span>{bounds[0]}</span><span>{bounds[1]}</span></div>
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {visible.map(({ id, name, actual }, i) => <li key={id} className="flex items-center gap-2 break-all">
        <span aria-hidden="true" className="shrink-0" style={{ width: 24, borderTop: `3px ${actual ? 'solid' : 'dashed'} ${actual ? 'var(--ink)' : COLORS[(i - 1) % COLORS.length]}` }} />{name}
      </li>)}
    </ul>
  </div>
}
