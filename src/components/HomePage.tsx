import { useState } from 'react'
import { emergencyMonths, monthSeries, totals, type TrendPoint } from '../domain/aggregate.ts'
import { itemsInMonth, summarizeMonth, summarizeYear, sumField, sumRemainders } from '../domain/cashflow.ts'
import { WIDGET_LABEL, UNIMPLEMENTED_WIDGETS, CATEGORY_LABEL, ACCOUNT_LABEL, KIND_LABEL } from '../domain/labels.ts'
import { formatMan, formatMonths, formatPercentChange, formatYen } from '../domain/money.ts'
import { currentMonth, latestMonth, shiftMonth, yearOf } from '../domain/months.ts'
import type { WidgetConfig, WidgetId } from '../domain/types.ts'
import { useStore } from '../state/store.tsx'
import { AllocationBars, TrendChart, YearTable } from './Charts.tsx'
import { CashflowBar } from './CashflowBar.tsx'
import { Card, Money } from './ui.tsx'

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
  if (!data) return null
  const widgets = [...data.dashboard].sort((a, b) => a.order - b.order)
  const summary = summarizeMonth(data.items, month)
  const yearRows = summarizeYear(data.items, yearOf(month))
  const points = monthSeries(data.snapshots)
  const figure = totals(data.assets)

  return (
    <div className="grid gap-3">
      <Card>
        <p className="text-sm muted">総資産</p>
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
      </Card>

      <Card>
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
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        {widgets.filter((widget) => widget.visible).map((widget) => (
          <div key={widget.id} className={wide(widget.id) ? 'md:col-span-2' : ''}>
            <Card title={WIDGET_LABEL[widget.id]}>
              <WidgetBody id={widget.id} month={month} summary={summary} yearRows={yearRows} points={points} figure={figure} />
            </Card>
          </div>
        ))}
      </div>

      <Card title="ホームの表示">
        <ul className="grid gap-2">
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
            </li>
          ))}
        </ul>
        <Phase3Controls sample={widgets[0]} />
      </Card>

      <Card title="これから追加するウィジェット">
        <p className="mb-3 text-sm muted">ここには名前だけを出しています。金額もグラフもありません。</p>
        <ul className="grid gap-2 text-sm">
          {UNIMPLEMENTED_WIDGETS.map((widget) => (
            <li key={widget.label} className="flex items-center justify-between gap-3">
              <span>{widget.label}</span>
              <span className="badge">{widget.phase}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

function WidgetBody({
  id,
  month,
  summary,
  yearRows,
  points,
  figure,
}: {
  id: WidgetId
  month: string
  summary: ReturnType<typeof summarizeMonth>
  yearRows: ReturnType<typeof summarizeYear>
  points: ReturnType<typeof monthSeries>
  figure: ReturnType<typeof totals>
}) {
  const data = useStore().data
  if (!data) return null
  if (id === 'assetTrend') {
    return <TrendChart points={points} field="total" caption="総資産の推移。縦軸は0円から。" />
  }
  if (id === 'netWorthTrend') {
    return <TrendChart points={points} field="net" caption="純資産の推移。縦軸は0円から。" />
  }
  if (id === 'allocation') {
    return (
      <AllocationBars
        total={figure.assets}
        rows={figure.byCategory.map((group) => ({ label: CATEGORY_LABEL[group.key], amount: group.amount }))}
      />
    )
  }
  if (id === 'assetList') {
    const rows = [...data.assets].sort((a, b) => b.marketValue - a.marketValue)
    if (rows.length === 0) return <p className="text-sm muted">資産がありません。</p>
    return (
      <ul className="grid gap-2 text-sm">
        {rows.map((asset) => (
          <li key={asset.id} className="flex items-baseline justify-between gap-3 border-b border-[var(--line)] pb-2">
            <span>
              {asset.name}
              <span className="muted"> · {CATEGORY_LABEL[asset.category]} · {ACCOUNT_LABEL[asset.accountSystem]}</span>
            </span>
            <Money value={asset.marketValue} />
          </li>
        ))}
      </ul>
    )
  }
  if (id === 'monthlyCashflow') {
    return (
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Stat label="資産形成余力" value={formatSigned(summary.formationCapacity)} detail="手取り − 生活費" />
          <Stat label="現金収支" value={formatSigned(summary.cashRemainder)} detail="手取り − 生活費 − 投資・積立" />
        </div>
        <CashflowBar summary={summary} />
        <p className="text-xs muted">投資・積立は生活費に含めず、現金から投資資産への移動として扱います。</p>
      </div>
    )
  }
  if (id === 'yearlyCashflow') {
    return (
      <YearTable
        rows={yearRows}
        income={sumField(yearRows, 'income')}
        living={sumField(yearRows, 'living')}
        investment={sumField(yearRows, 'investment')}
        remainder={sumRemainders(yearRows)}
      />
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
            <li key={item.id} className="flex justify-between gap-3">
              <span>{item.name} · {KIND_LABEL[item.kind]}</span>
              <Money value={item.amount} />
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

function Phase3Controls({ sample }: { sample: WidgetConfig | undefined }) {
  return (
    <div className="mt-4 border-t border-[var(--line)] pt-3">
      <p className="text-sm">表示サイズ、集計期間、個人と世帯の範囲、グラフと表の切替は Phase 3 です。下の操作は無効です。</p>
      <fieldset disabled className="mt-3 grid gap-3 opacity-70 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          サイズ
          <select className="select" value={sample?.size ?? 'md'} onChange={() => undefined}>
            <option value="sm">小</option>
            <option value="md">中</option>
            <option value="lg">大</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          集計期間
          <select className="select" value={sample?.period ?? 'all'} onChange={() => undefined}>
            <option value="month">月</option>
            <option value="year">年</option>
            <option value="all">全期間</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          表示範囲
          <select className="select" value={sample?.scope ?? 'all'} onChange={() => undefined}>
            <option value="all">すべて</option>
            <option value="personal">個人</option>
            <option value="household">世帯</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          グラフと表
          <select className="select" value={sample?.view ?? 'chart'} onChange={() => undefined}>
            <option value="chart">グラフ</option>
            <option value="table">表</option>
          </select>
        </label>
      </fieldset>
    </div>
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

function wide(id: WidgetId): boolean {
  return id === 'monthlyCashflow' || id === 'yearlyCashflow' || id === 'assetList' || id === 'allocation'
}
