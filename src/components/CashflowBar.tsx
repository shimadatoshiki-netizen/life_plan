import { buildBar, type CashflowSummary } from '../domain/cashflow.ts'
import { formatSignedYen, formatYen } from '../domain/money.ts'

export function CashflowBar({ summary }: { summary: CashflowSummary }) {
  const empty = summary.income === 0 && summary.fixed === 0 && summary.variable === 0 && summary.investment === 0
  if (empty) return <p className="text-sm muted">この月の明細はまだありません。</p>
  const bar = buildBar(summary)
  const label = [
    `手取り ${formatYen(summary.income)}`,
    `固定費 ${formatYen(summary.fixed)}`,
    `変動費 ${formatYen(summary.variable)}`,
    `投資・積立 ${formatYen(summary.investment)}`,
    `現金収支 ${formatSignedYen(summary.cashRemainder)}`,
    summary.shortfall > 0 ? `不足 ${formatYen(summary.shortfall)}` : '不足 0円',
  ].join('、')
  const ratio = Math.min(Math.max(bar.incomeRatio, 0), 1)
  const markAlign = ratio > 0.66 ? 'translateX(-100%)' : ratio < 0.34 ? 'translateX(0)' : 'translateX(-50%)'
  return (
    <div>
      <div className="relative mt-7">
        <span
          className="absolute bottom-full mb-1 whitespace-nowrap text-xs leading-none"
          style={{ left: `${ratio * 100}%`, transform: markAlign }}
        >
          手取り <span className="num">{formatYen(summary.income)}</span>
        </span>
        <div className="relative h-11 overflow-hidden rounded-lg bg-[var(--track)]" role="img" aria-label={label}>
          <div className="flex h-full">
            {bar.segments.map((segment) => (
              <div
                key={segment.key}
                className={`bar-${segment.key} h-full`}
                style={{ width: `${(segment.amount / bar.scale) * 100}%` }}
                title={`${segment.label} ${formatYen(segment.amount)}`}
              />
            ))}
          </div>
          {bar.shortfall > 0 ? (
            <div
              className="bar-shortfall absolute inset-y-0 flex items-center justify-center text-xs font-semibold"
              style={{ left: `${bar.incomeRatio * 100}%`, width: `${bar.shortfallRatio * 100}%` }}
            >
              不足
            </div>
          ) : null}
          <div className="absolute inset-y-0 w-0.5 bg-[var(--mark)]" style={{ left: `calc(${bar.incomeRatio * 100}% - 1px)` }} />
        </div>
      </div>
      <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
        <Legend swatch="bar-fixed" label="固定費" value={formatYen(summary.fixed)} />
        <Legend swatch="bar-variable" label="変動費" value={formatYen(summary.variable)} />
        <Legend swatch="bar-investment" label="投資・積立" value={formatYen(summary.investment)} />
        <Legend swatch="bar-remainder" label="残る現金" value={summary.cashRemainder > 0 ? formatSignedYen(summary.cashRemainder) : '0円'} />
        <Legend swatch="bar-shortfall" label="不足" value={summary.shortfall > 0 ? formatSignedYen(-summary.shortfall) : '0円'} />
      </ul>
    </div>
  )
}

function Legend({ swatch, label, value }: { swatch: string; label: string; value: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`swatch ${swatch}`} />
      <span>{label}</span>
      <span className="num">{value}</span>
    </li>
  )
}
