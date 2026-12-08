import type { TrendPoint } from '../domain/aggregate.ts'
import type { CashflowSummary } from '../domain/cashflow.ts'
import { formatMan, formatSignedYen, formatYen } from '../domain/money.ts'
import { shortMonth } from '../domain/months.ts'
import { Money } from './ui.tsx'

export function TrendChart({
  points,
  field,
  caption,
}: {
  points: TrendPoint[]
  field: 'total' | 'net'
  caption: string
}) {
  if (points.length < 2) return <p className="text-sm muted">2か月以上の記録が必要です。</p>
  const values = points.map((point) => point[field])
  const max = Math.max(...values, 0)
  const min = Math.min(...values, 0)
  const width = 640
  const height = 190
  const padL = 12
  const padR = 12
  const padT = 28
  const padB = 28
  const span = max - min || 1
  const x = (index: number) => padL + (index * (width - padL - padR)) / Math.max(points.length - 1, 1)
  const y = (value: number) => padT + ((max - value) * (height - padT - padB)) / span
  const path = values.map((value, index) => `${index === 0 ? 'M' : 'L'} ${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(' ')
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full" role="img" aria-label={caption}>
        <line x1={padL} x2={width - padR} y1={y(0)} y2={y(0)} stroke="var(--line)" />
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.5" />
        {points.map((point, index) => (
          <g key={point.month}>
            <circle cx={x(index)} cy={y(point[field])} r="3.5" fill="var(--accent)" />
            <text x={x(index)} y={y(point[field]) - 8} textAnchor="middle" fontSize="12" fill="var(--ink)">
              {formatMan(point[field])}
            </text>
            <text x={x(index)} y={height - 8} textAnchor="middle" fontSize="12" fill="var(--muted)">
              {shortMonth(point.month)}
            </text>
          </g>
        ))}
      </svg>
      <p className="text-xs muted">縦軸は 0 円からです。</p>
    </div>
  )
}

export function AllocationBars({ rows, total }: { rows: { label: string; amount: number }[]; total: number }) {
  if (total <= 0) return <p className="text-sm muted">資産がありません。</p>
  return (
    <div className="grid gap-2">
      {rows.map((row) => {
        const ratio = (row.amount / total) * 100
        return (
          <div key={row.label}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span>{row.label}</span>
              <span className="num">
                {formatYen(row.amount)}（{ratio.toFixed(1)}%）
              </span>
            </div>
            <div className="mt-1 h-2 rounded bg-[var(--track)]">
              <div className="h-2 rounded bg-[var(--accent)]" style={{ width: `${ratio}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function YearTable({
  rows,
  income,
  living,
  investment,
  remainder,
}: {
  rows: { month: string; summary: CashflowSummary }[]
  income: number
  living: number
  investment: number
  remainder: number
}) {
  if (rows.length === 0) return <p className="text-sm muted">この年の収支はまだありません。</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="muted">
          <tr>
            <th className="py-1 pr-3 font-medium">月</th>
            <th className="py-1 pr-3 font-medium">手取り</th>
            <th className="py-1 pr-3 font-medium">生活費</th>
            <th className="py-1 pr-3 font-medium">投資・積立</th>
            <th className="py-1 font-medium">現金収支</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.month} className="border-t border-[var(--line)]">
              <td className="py-1 pr-3">{row.month}</td>
              <td className="py-1 pr-3"><Money value={row.summary.income} /></td>
              <td className="py-1 pr-3"><Money value={row.summary.living} /></td>
              <td className="py-1 pr-3"><Money value={row.summary.investment} /></td>
              <td className="py-1">
                <Money value={row.summary.cashRemainder} signed />
                {row.summary.shortfall > 0 ? <span className="bad"> 不足</span> : null}
              </td>
            </tr>
          ))}
          <tr className="border-t border-[var(--line)] font-medium">
            <td className="py-1 pr-3">合計</td>
            <td className="py-1 pr-3"><Money value={income} /></td>
            <td className="py-1 pr-3"><Money value={living} /></td>
            <td className="py-1 pr-3"><Money value={investment} /></td>
            <td className="py-1">{formatSignedYen(remainder)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-xs muted">年間の現金収支は各月の通算です。不足の月は行に残しています。</p>
    </div>
  )
}
