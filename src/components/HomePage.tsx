import { useState } from 'react'
import { emergencyMonths, monthSeries, totals, type TrendPoint } from '../domain/aggregate.ts'
import { itemsInMonth, summarize, summarizeMonth, summarizeYear, sumField, sumRemainders } from '../domain/cashflow.ts'
import { WIDGET_LABEL, CATEGORY_LABEL, ACCOUNT_LABEL, KIND_LABEL, CASHFLOW_KINDS } from '../domain/labels.ts'
import { formatMan, formatMonths, formatPercentChange, formatSignedYen, formatYen } from '../domain/money.ts'
import { currentMonth, latestMonth, shiftMonth, todayIso, yearOf } from '../domain/months.ts'
import { monthsInPeriod } from '../domain/review.ts'
import type { Asset, CashflowItem, WidgetConfig, WidgetId, WidgetPeriod } from '../domain/types.ts'
import { useStore } from '../state/store.tsx'
import { normalTemplate } from '../domain/cashflowTargets.ts'
import { INTERESTS } from '../domain/onboarding.ts'
import { BASE_SCENARIO } from '../domain/scenarios.ts'
import { forecastScenario } from '../engine/scenarioComparison.ts'
import { DECISION_THEMES } from '../domain/decisionThemes.ts'
import { AllocationPie, TrendChart, YearTable } from './Charts.tsx'
import { CashflowBar } from './CashflowBar.tsx'
import { StartingPoint } from './StartingPoint.tsx'
import { Card, Money, Notice } from './ui.tsx'
import { YenPad } from './YenPad.tsx'

export function HomePage() {
  const store = useStore()
  const data = store.data
  if (!data) return null
  const figure = totals(data.assets)
  const points = monthSeries(data.snapshots)
  const prior = changeAgainst(points, 1)
  const yearAgo = changeAgainst(points, 12)
  const initialMonth = latestMonth(data.items.map((item) => item.month), currentMonth())
  return (
    <HomeBody
      figureAssets={figure.assets}
      figureNet={figure.net}
      figureLiquid={figure.liquid}
      prior={prior}
      yearAgo={yearAgo}
      initialMonth={initialMonth}
    />
  )
}

function HomeBody({
  figureAssets,
  figureNet,
  figureLiquid,
  prior,
  yearAgo,
  initialMonth,
}: {
  figureAssets: number
  figureNet: number
  figureLiquid: number
  prior: { delta: number; previous: number } | null
  yearAgo: { delta: number; previous: number } | null
  initialMonth: string
}) {
  const store = useStore()
  const data = store.data
  const [month, setMonth] = useState(initialMonth)
  const [notice, setNotice] = useState('')
  const [pad, setPad] = useState<null | { title: string; initial: string; commit: (value: number) => void }>(null)
  if (!data) return null
  const widgets = [...data.dashboard].sort((a, b) => a.order - b.order)
  const hasAssets = data.assets.length > 0
  const hasCashflow = data.items.length > 0
  const availableWidgets = widgets.filter(({ id, visible }) => visible && (
    id === 'monthlyCashflow' || id === 'yearlyCashflow' || id === 'investmentStatus' ? hasCashflow
      : id === 'emergencyFund' ? hasAssets && hasCashflow : hasAssets))
  const summary = summarizeMonth(data.items, month)
  const yearRows = summarizeYear(data.items, yearOf(month))
  const points = monthSeries(data.snapshots)
  const figure = totals(data.assets)

  const openAsset = (asset: Asset) => {
    setPad({
      title: `${asset.name}の評価額`,
      initial: String(asset.marketValue),
      commit: (value) => {
        const balance = asset.balance === asset.marketValue ? value : asset.balance
        const error = store.saveAsset({ ...asset, marketValue: value, balance, updatedOn: todayIso() }, 'edit')
        setNotice(error ?? `${asset.name}の評価額を更新しました`)
        if (!error) setPad(null)
      },
    })
  }
  const openItem = (item: CashflowItem) => {
    setPad({
      title: `${item.name}の金額`,
      initial: String(item.amount),
      commit: (value) => {
        const error = store.saveItem({ ...item, amount: value })
        setNotice(error ?? `${item.name}の金額を更新しました`)
        if (!error) setPad(null)
      },
    })
  }

  return (
    <div className="grid gap-3">
      {notice ? <Notice>{notice}</Notice> : null}
      <StartingPoint />
      <HomePriorities />
      <Card title="人生から考える">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm muted">今考えたいテーマを選び、お金・時間・価値観・経験から比べます。</p>
          <div className="flex flex-wrap gap-2">
            {DECISION_THEMES.map(({ id, title }) => (
              <a key={id} className="btn btn-primary inline-block" href={`#/scenario?decision=${id}`}>{title}</a>
            ))}
          </div>
        </div>
      </Card>
      <Card title="今の生活から考える">
        <p className="text-sm">生活を支える収入・住まい・人とのつながりを、変わった場合の代替手段と一緒に考えます。</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <a className="btn" href="#/analysis?focus=life">今の生活から気づきを探す</a>
          {data.planSnapshots[0] ? <a className="btn" href={`#/scenario?plan=${encodeURIComponent(data.planSnapshots[0].scenarioId)}`}>メインプランを見直す</a> : null}
        </div>
      </Card>
      {hasAssets ? <Card>
        <p className="text-sm muted">総資産（記録した範囲）</p>
        <p className="num text-4xl font-semibold tracking-tight md:text-5xl">{formatMan(figureAssets)}</p>
        <p className="num text-sm muted">{formatYen(figureAssets)}</p>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="純資産" value={formatMan(figureNet)} detail={formatYen(figureNet)} />
          <Stat label="すぐ使える資産" value={formatMan(figureLiquid)} detail={formatYen(figureLiquid)} />
          <Stat
            label="総資産の前月比"
            value={prior ? formatSigned(prior.delta) : '記録がありません'}
            detail={prior ? formatPercentChange(prior.delta, prior.previous) ?? '比較できません' : '前月のスナップショットがありません'}
          />
          <Stat
            label="総資産の前年比"
            value={yearAgo ? formatSigned(yearAgo.delta) : '記録がありません'}
            detail={yearAgo ? formatPercentChange(yearAgo.delta, yearAgo.previous) ?? '比較できません' : '前年の同じ月の記録がありません'}
          />
        </div>
      </Card> : null}

      {hasCashflow ? <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="grid gap-1 text-sm">
            <span className="muted">表示する月</span>
            <input className="field" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </label>
          <div className="flex gap-2">
            <button type="button" className="btn" onClick={() => setMonth(shiftMonth(month, -1))}>前の月</button>
            <button type="button" className="btn" onClick={() => setMonth(shiftMonth(month, 1))}>次の月</button>
          </div>
        </div>
      </Card> : null}

      {availableWidgets.length ? <div className="grid gap-3 md:grid-cols-2">
        {availableWidgets.map((widget) => (
          <div key={widget.id} className={spanClass(widget)}>
            <Card title={WIDGET_LABEL[widget.id]}>
              <WidgetBody widget={widget} month={month} summary={summary} yearRows={yearRows} points={points} figure={figure} onEditAsset={openAsset} onEditItem={openItem} />
            </Card>
          </div>
        ))}
      </div> : null}

      <details className="card p-4">
        <summary className="cursor-pointer text-sm font-semibold">ホームの表示</summary>
        <ul className="mt-3 grid gap-2">
          {widgets.map((widget, index) => (
            <li key={widget.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={widget.visible}
                  onChange={(event) => store.setWidgetVisible(widget.id, event.target.checked)}
                />
                {WIDGET_LABEL[widget.id]}
              </label>
              <span className="flex gap-2">
                <button type="button" className="btn" disabled={index === 0} onClick={() => store.moveWidget(widget.id, -1)}>上へ</button>
                <button type="button" className="btn" disabled={index === widgets.length - 1} onClick={() => store.moveWidget(widget.id, 1)}>下へ</button>
              </span>
              <WidgetOptions widget={widget} />
            </li>
          ))}
        </ul>
      </details>
      {pad ? <YenPad title={pad.title} initial={pad.initial} onCommit={pad.commit} onClose={() => setPad(null)} /> : null}
    </div>
  )
}

function HomePriorities() {
  const data = useStore().data
  if (!data) return null
  const interests = data.onboarding?.status === 'completed' ? data.onboarding.interests : []
  const chosen = INTERESTS.filter(({ id }) => interests.includes(id))
  const template = normalTemplate(data.templates)
  const forecast = forecastScenario(data, BASE_SCENARIO, 10, new Date())
  const result = 'points' in forecast ? forecast.points.at(-1) : undefined
  const basis = forecast.reference
  const income = template ? basis.income : null
  const living = template ? basis.living : null
  const investment = template ? basis.investment : null
  const surplus = income !== null && living !== null && investment !== null ? income - living - investment : null
  const known = (value: number | null) => value === null ? '未確認' : formatYen(value)
  return <Card title="現在地とこれから">
    <dl className="grid gap-x-5 gap-y-3 text-sm sm:grid-cols-2">
      <div><dt className="font-medium">普段のお金の流れ</dt><dd className="muted">
        手取り {known(income)} ／ 生活費 {known(living)} ／ 積立 {known(investment)}
      </dd><dd>毎月の現金余剰 {surplus === null || !Number.isSafeInteger(surplus) ? '未確認' : formatSignedYen(surplus)}</dd></div>
      <div><dt className="font-medium">今の生活を続けると、10年後は？</dt>
        <dd>{result ? `現金残高の試算 ${formatYen(result.cash)}` : '未試算。現金残高と普段の収支がそろうと確認できます。'}</dd>
        <dd><a className="underline" href="#/scenario">将来の予定と予測を見る</a></dd></div>
    </dl>
    {chosen.length ? <div className="mt-3 border-t border-[var(--line)] pt-3">
      <h3 className="mb-2 text-sm font-medium">気になっていること</h3>
      <div className="flex flex-wrap gap-2">{chosen.map(({ id, label, href }) => <a key={id} href={href} className="btn text-sm">{label}</a>)}</div>
    </div> : null}
  </Card>
}

function WidgetBody({
  widget,
  month,
  summary,
  yearRows,
  points,
  figure,
  onEditAsset,
  onEditItem,
}: {
  widget: WidgetConfig
  month: string
  summary: ReturnType<typeof summarizeMonth>
  yearRows: ReturnType<typeof summarizeYear>
  points: ReturnType<typeof monthSeries>
  figure: ReturnType<typeof totals>
  onEditAsset: (asset: Asset) => void
  onEditItem: (item: CashflowItem) => void
}) {
  const data = useStore().data
  if (!data) return null
  if (widget.scope === 'household') {
    return <p className="text-sm">世帯の記録はまだありません。資産と収支は個人のままです。</p>
  }
  const id = widget.id
  const shown = points.filter((point) => monthsInPeriod([point.month], widget.period, month).includes(point.month))
  const note = <PeriodNote id={id} period={widget.period} month={month} />
  if (id === 'assetTrend' || id === 'netWorthTrend') {
    const field = id === 'assetTrend' ? 'total' : 'net'
    const caption = id === 'assetTrend' ? '総資産の推移。縦軸は0円から。' : '純資産の推移。縦軸は0円から。'
    return (
      <div>
        {widget.view === 'table'
          ? <TrendTable points={shown} field={field} />
          : <TrendChart points={shown} field={field} caption={caption} />}
        {note}
      </div>
    )
  }
  if (id === 'allocation') {
    const rows = figure.byCategory.map((group) => ({ label: CATEGORY_LABEL[group.key], amount: group.amount }))
    return (
      <div>
        {widget.view === 'table' ? <AmountTable rows={rows} /> : <AllocationPie total={figure.assets} rows={rows} />}
        <p className="mt-2 text-xs muted">NISA と iDeCo は種類の中に含まれ、円には重ねて足していません。</p>
        {note}
      </div>
    )
  }
  if (id === 'assetList') {
    const rows = [...data.assets].sort((a, b) => b.marketValue - a.marketValue)
    if (rows.length === 0) return <p className="text-sm muted">資産がありません。</p>
    return (
      <div className="grid gap-2">
        <p className="text-xs muted">金額をタップすると電卓が開き、その場で評価額を直せます。</p>
        <ul className="grid text-sm">
          {rows.map((asset) => (
            <li key={asset.id} className="border-b border-[var(--line)]">
              <button type="button" className="amount-hit" onClick={() => onEditAsset(asset)} aria-label={`${asset.name}の評価額を編集`}>
                <span>
                  {asset.name}
                  <span className="muted"> · {CATEGORY_LABEL[asset.category]} · {ACCOUNT_LABEL[asset.accountSystem]}</span>
                </span>
                <Money value={asset.marketValue} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    )
  }
  if (id === 'monthlyCashflow') {
    const flow = widget.period === 'month'
      ? summary
      : summarize(data.items.filter((item) => widget.period === 'all' || item.month.startsWith(month.slice(0, 4))))
    return (
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Stat label="資産形成余力" value={formatSigned(flow.formationCapacity)} detail="手取り − 生活費" />
          <Stat label="現金収支" value={formatSigned(flow.cashRemainder)} detail="手取り − 生活費 − 投資・積立" />
        </div>
        {widget.view === 'chart' ? <CashflowBar summary={flow} /> : null}
        <p className="text-xs muted">金額をタップすると電卓が開き、この月の明細をその場で直せます。投資・積立は生活費に含めません。</p>
        {note}
        <MonthItems month={month} onEditItem={onEditItem} />
      </div>
    )
  }
  if (id === 'yearlyCashflow') {
    const rows = widget.period === 'month' ? yearRows.filter((row) => row.month === month) : yearRows
    return (
      <div>
        <YearTable
          rows={rows}
          income={sumField(rows, 'income')}
          living={sumField(rows, 'living')}
          investment={sumField(rows, 'investment')}
          remainder={sumRemainders(rows)}
        />
        {note}
      </div>
    )
  }
  if (id === 'investmentStatus') {
    const rows = itemsInMonth(data.items, month).filter((item) => item.kind === 'investment')
    return (
      <div className="grid gap-2 text-sm">
        <p>今月の投資・積立 <Money value={summary.investment} /></p>
        {rows.length === 0 ? <p className="muted">この月の積立はありません。</p> : null}
        <ul>
          {rows.map((item) => (
            <li key={item.id}>
              <button type="button" className="amount-hit" onClick={() => onEditItem(item)} aria-label={`${item.name}の金額を編集`}>
                <span>{item.name} · {KIND_LABEL[item.kind]}</span>
                <Money value={item.amount} />
              </button>
            </li>
          ))}
        </ul>
        <p className="text-xs muted">消費ではなく、資産の間の移動です。</p>
      </div>
    )
  }
  const months = emergencyMonths(figure.liquid, summary.living)
  return (
    <div>
      <p className="num text-3xl font-semibold">{formatMonths(months)}</p>
      <p className="mt-2 text-sm muted">
        {month} の生活費 {formatYen(summary.living)} に対して、すぐ使える資産 {formatYen(figure.liquid)} が何か月分かです。診断や改善案ではありません。
      </p>
    </div>
  )
}

function WidgetOptions({ widget }: { widget: WidgetConfig }) {
  const store = useStore()
  const name = WIDGET_LABEL[widget.id]
  return (
    <div className="grid w-full gap-2 sm:grid-cols-4">
      <label className="grid gap-1 text-xs">
        サイズ
        <select className="select" aria-label={`${name}のサイズ`} value={widget.size} onChange={(event) => store.setWidgetOptions(widget.id, { size: event.target.value as WidgetConfig['size'] })}>
          <option value="sm">小</option>
          <option value="md">中</option>
          <option value="lg">大</option>
        </select>
      </label>
      <label className="grid gap-1 text-xs">
        集計期間
        <select className="select" aria-label={`${name}の集計期間`} value={widget.period} onChange={(event) => store.setWidgetOptions(widget.id, { period: event.target.value as WidgetConfig['period'] })}>
          <option value="month">月</option>
          <option value="year">年</option>
          <option value="all">全期間</option>
        </select>
      </label>
      <label className="grid gap-1 text-xs">
        表示範囲
        <select className="select" aria-label={`${name}の表示範囲`} value={widget.scope} onChange={(event) => store.setWidgetOptions(widget.id, { scope: event.target.value as WidgetConfig['scope'] })}>
          <option value="all">すべて</option>
          <option value="personal">個人</option>
          <option value="household">世帯</option>
        </select>
      </label>
      <label className="grid gap-1 text-xs">
        グラフと表
        <select className="select" aria-label={`${name}のグラフと表`} value={widget.view} onChange={(event) => store.setWidgetOptions(widget.id, { view: event.target.value as WidgetConfig['view'] })}>
          <option value="chart">グラフ</option>
          <option value="table">表</option>
        </select>
      </label>
    </div>
  )
}

function PeriodNote({ id, period, month }: { id: WidgetId; period: WidgetPeriod; month: string }) {
  const text = periodNote(id, period, month)
  if (!text) return null
  return <p className="mt-2 text-xs muted">{text}</p>
}

function periodNote(id: WidgetId, period: WidgetPeriod, month: string): string | null {
  if (id === 'assetTrend' || id === 'netWorthTrend') {
    if (period === 'month') return `${month} だけです。線にするには2か月以上が要ります。`
    if (period === 'year') return `${month.slice(0, 4)}年の記録です。`
  }
  if (id === 'allocation' && period !== 'all') return '資産配分はいまの評価額です。期間では分けません。'
  if (id === 'monthlyCashflow' && period === 'year') return `${month.slice(0, 4)}年の合計です。明細は上で選んだ月です。`
  if (id === 'monthlyCashflow' && period === 'all') return '記録のある月の合計です。明細は上で選んだ月です。'
  if (id === 'yearlyCashflow' && period === 'month') return `${month} の1行です。`
  if (id === 'yearlyCashflow' && period === 'all') return '年間収支は、選んだ月の年です。'
  return null
}

function TrendTable({ points, field }: { points: TrendPoint[]; field: 'total' | 'net' }) {
  if (points.length === 0) return <p className="text-sm muted">この期間の記録がありません。</p>
  return (
    <table className="w-full text-sm">
      <thead className="muted">
        <tr>
          <th className="py-1 text-left font-medium">月</th>
          <th className="py-1 text-right font-medium">金額</th>
        </tr>
      </thead>
      <tbody>
        {points.map((point) => (
          <tr key={point.month} className="border-t border-[var(--line)]">
            <td className="py-1">{point.month}</td>
            <td className="num py-1 text-right"><Money value={field === 'total' ? point.total : point.net} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function AmountTable({ rows }: { rows: { label: string; amount: number }[] }) {
  if (rows.length === 0) return <p className="text-sm muted">資産がありません。</p>
  return (
    <table className="w-full text-sm">
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className="border-t border-[var(--line)]">
            <td className="py-1">{row.label}</td>
            <td className="num py-1 text-right"><Money value={row.amount} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function MonthItems({ month, onEditItem }: { month: string; onEditItem: (item: CashflowItem) => void }) {
  const data = useStore().data
  if (!data) return null
  const rows = itemsInMonth(data.items, month)
  if (rows.length === 0) return <p className="text-sm muted">この月の明細はありません。</p>
  return (
    <ul className="grid text-sm">
      {CASHFLOW_KINDS.flatMap((kind) => rows.filter((item) => item.kind === kind)).map((item) => (
        <li key={item.id} className="border-b border-[var(--line)]">
          <button type="button" className="amount-hit" onClick={() => onEditItem(item)} aria-label={`${item.group.trim() === '' ? item.name : `${item.group.trim()} / ${item.name}`}の金額を編集`}>
            <span>{item.group.trim() === '' ? item.name : `${item.group.trim()} / ${item.name}`} · {KIND_LABEL[item.kind]}</span>
            <Money value={item.amount} />
          </button>
        </li>
      ))}
    </ul>
  )
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div>
      <p className="text-xs muted">{label}</p>
      <p className="num text-lg font-semibold">{value}</p>
      <p className="text-xs muted">{detail}</p>
    </div>
  )
}

function changeAgainst(points: TrendPoint[], monthsBack: number): { delta: number; previous: number } | null {
  const latest = points.at(-1)
  if (!latest) return null
  const previous = points.find((point) => point.month === shiftMonth(latest.month, -monthsBack))
  if (!previous) return null
  return { delta: latest.total - previous.total, previous: previous.total }
}

function formatSigned(value: number): string {
  if (value > 0) return `+${formatMan(value)}`
  if (value < 0) return `−${formatMan(Math.abs(value))}`
  return formatMan(0)
}

function spanClass(widget: WidgetConfig): string {
  if (widget.size === 'lg') return 'md:col-span-2'
  if (widget.size === 'sm') return ''
  return wide(widget.id) ? 'md:col-span-2' : ''
}

function wide(id: WidgetId): boolean {
  return id === 'monthlyCashflow' || id === 'yearlyCashflow' || id === 'assetList' || id === 'allocation'
}
