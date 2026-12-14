import { useStore } from '../state/store.tsx'
import { decisionTheme } from '../domain/decisionThemes.ts'
import { ComparisonView, DecisionPreviewLink } from './DecisionFlow.tsx'
import { PlanDetails } from './MainPlan.tsx'
import { Card } from './ui.tsx'

export function HistoryPage() {
  const data = useStore().data
  if (!data) return null
  const focusedDecision = new URLSearchParams(window.location.hash.split('?')[1]).get('decision')
  return (
    <div className="grid gap-3">
      <Card title="メインプランの採用履歴">
        {!data.planSnapshots.length ? <p className="text-sm muted">採用した計画はまだありません。</p> : null}
        {data.planSnapshots.map((entry, i) => <details key={entry.id} className="border-b border-[var(--line)] py-2">
          <summary className="cursor-pointer">{entry.name}／{i === 0 ? '採用中' : '以前の採用'}／{formatWhen(entry.adoptedAt)}</summary>
          <div className="py-2 grid gap-2">{entry.reason ? <p className="text-sm break-words">{entry.reason}</p> : null}<PlanDetails entry={entry} /></div>
        </details>)}
      </Card>
      <Card title="イベントの実行記録">
        {!data.eventExecutions.length ? <p className="text-sm muted">実行記録はまだありません。</p> : null}
        <ul className="grid gap-1 text-sm">{data.eventExecutions.map((entry) => <li key={entry.seriesId}>
          {entry.month}　{data.lifeEvents.find(({ id }) => id === entry.eventId)?.title}　{entry.amount.toLocaleString('ja-JP')}円
          {entry.itemId ? '・収支明細へ記帳済み' : '・実行のみ記録'}
        </li>)}</ul>
      </Card>
      <Card title="意思決定の履歴">
        {data.decisions.length === 0 ? <p className="text-sm muted">まだ判断の記録はありません。</p> : null}
        <div className="grid gap-2">
          {data.decisions.map((entry) => {
            const chosen = entry.comparison.options.find((option) => option.id === entry.selectedId)
            const applied = data.appliedParts.find(({ decisionId, cancelledAt }) => decisionId === entry.id && cancelledAt === null)
            return (
              <details className="rounded-xl border border-[var(--line)] p-3" key={entry.id} open={focusedDecision === entry.id || undefined}>
                <summary className="cursor-pointer">
                  <strong>{entry.comparison.title}</strong>
                  <span className="ml-2 text-sm">{chosen ? chosen.title : '保留'}</span>
                  {applied ? <span className="ml-2 text-sm">{applied.mode === 'cash' ? '修正案に反映済み' : '修正案に前提メモあり'}</span> : null}
                  <span className="ml-2 text-xs muted">{formatWhen(entry.recordedAt)}{entry.previousId ? ' · 再検討' : ''}</span>
                </summary>
                <div className="mt-3 grid gap-3">
                  {entry.reason ? <p className="text-sm whitespace-pre-wrap break-words">判断理由　{entry.reason}</p> : null}
                  {entry.reviewWhen ? <p className="text-sm whitespace-pre-wrap break-words">見直すきっかけ　{entry.reviewWhen}</p> : null}
                  <ComparisonView comparison={entry.comparison} />
                  <div className="flex flex-wrap gap-2">
                    {decisionTheme(entry.comparison.themeId)
                      ? <a className="btn w-fit" href={`#/scenario?review=${encodeURIComponent(entry.id)}`}>この判断を再検討する</a> : null}
                    <DecisionPreviewLink decision={entry} />
                  </div>
                </div>
              </details>
            )
          })}
        </div>
      </Card>
      <Card title="記録">
        {data.history.length === 0 ? <p className="text-sm muted">まだ記録がありません。</p> : null}
        <ul className="grid gap-3">
          {data.history.map((event) => (
            <li key={event.id} className="border-b border-[var(--line)] pb-3">
              <p>{event.summary}</p>
              <p className="text-xs muted">{formatWhen(event.at)}</p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

function formatWhen(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
