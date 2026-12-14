import type { TrendPoint } from '../domain/aggregate.ts'
import type { PlanPoint } from '../engine/plan.ts'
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

const SLICE_COLORS = ['#1e6b45', '#2c6fbe', '#c4a15a', '#8a5a44', '#6f6a63', '#2f8f5b', '#7a4e8a', '#d6453d']

export function AllocationPie({ rows, total }: { rows: { label: string; amount: number }[]; total: number }) {
  const slices = rows.filter((row) => row.amount > 0)
  if (total <= 0 || slices.length === 0) return <p className="text-sm muted">資産がありません。</p>
  const label = slices.map((row) => `${row.label} ${((row.amount / total) * 100).toFixed(1)}%`).join('、')
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[11rem_1fr]">
      <svg viewBox="0 0 160 160" className="mx-auto h-44 w-44" role="img" aria-label={`資産配分。${label}`}>
        {slices.length === 1 ? (
          <circle cx="80" cy="80" r="70" fill={SLICE_COLORS[0]} />
        ) : (
          piePaths(slices, total).map((slice) => <path key={slice.label} d={slice.d} fill={slice.color} />)
        )}
      </svg>
      <ul className="grid gap-2">
        {slices.map((row, index) => {
          const ratio = (row.amount / total) * 100
          return (
            <li key={row.label} className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-sm" style={{ background: SLICE_COLORS[index % SLICE_COLORS.length] }} />
                {row.label}
              </span>
              <span className="num">
                {formatYen(row.amount)}（{ratio.toFixed(1)}%）
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function piePaths(rows: { label: string; amount: number }[], total: number): { label: string; d: string; color: string }[] {
  let angle = -Math.PI / 2
  return rows.map((row, index) => {
    const sweep = (row.amount / total) * Math.PI * 2
    const start = angle
    const end = angle + sweep
    angle = end
    const large = sweep > Math.PI ? 1 : 0
    const x1 = 80 + 70 * Math.cos(start)
    const y1 = 80 + 70 * Math.sin(start)
    const x2 = 80 + 70 * Math.cos(end)
    const y2 = 80 + 70 * Math.sin(end)
    return {
      label: row.label,
      color: SLICE_COLORS[index % SLICE_COLORS.length],
      d: `M 80 80 L ${x1.toFixed(2)} ${y1.toFixed(2)} A 70 70 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`,
    }
  })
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

export function PlanChart({
  original, adjusted, metric = 'net', labels = ['当初計画', '調整後'], dashed = false,
}: {
  original: PlanPoint[]
  adjusted: PlanPoint[]
  metric?: 'net' | 'cash'
  labels?: readonly [string, string]
  dashed?: boolean
}) {
  if (original.length < 2 || adjusted.length !== original.length) return <p className="text-sm muted">推移を描く期間が足りません。</p>
  const values = [...original.map((point) => point[metric]), ...adjusted.map((point) => point[metric])]
  const max = Math.max(...values, 0)
  const min = Math.min(...values, 0)
  const width = 640
  const height = 220
  const padL = 12
  const padR = 12
  const padT = 16
  const padB = 28
  const span = max - min || 1
  const x = (index: number) => padL + (index * (width - padL - padR)) / Math.max(original.length - 1, 1)
  const y = (value: number) => padT + ((max - value) * (height - padT - padB)) / span
  const line = (points: PlanPoint[]) => points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${x(index).toFixed(1)} ${y(point[metric]).toFixed(1)}`).join(' ')
  const start = original[0]
  const endOriginal = original.at(-1)
  const endAdjusted = adjusted.at(-1)
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-52 w-full" role="img" aria-label={`${labels.join('と')}の${metric === 'net' ? '純資産' : '現金残高'}。開始 ${formatYen(start[metric])}。${labels[0]}の終点 ${formatYen(endOriginal?.[metric] ?? 0)}。${labels[1]}の終点 ${formatYen(endAdjusted?.[metric] ?? 0)}。`}>
        <line x1={padL} x2={width - padR} y1={y(0)} y2={y(0)} stroke="var(--line)" />
        <path d={line(original)} fill="none" stroke="var(--fixed)" strokeWidth="2.5" />
        <path d={line(adjusted)} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeDasharray={dashed ? '6 4' : undefined} />
        {original.map((point, index) => {
          const step = original.length > 12 ? 5 : 1
          if (index % step !== 0 && index !== original.length - 1) return null
          return (
            <text key={point.month} x={x(index)} y={height - 8} textAnchor="middle" fontSize="12" fill="var(--muted)">
              {point.month.slice(0, 4)}
            </text>
          )
        })}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4 text-sm">
        <span className="flex items-center gap-2"><span className="inline-block h-1 w-6" style={{ background: 'var(--fixed)' }} />{labels[0]}</span>
        <span className="flex items-center gap-2"><span className={dashed ? 'inline-block w-6 border-t-2 border-dashed border-[var(--accent)]' : 'inline-block h-1 w-6 bg-[var(--accent)]'} />{labels[1]}</span>
      </div>
    </div>
  )
}
