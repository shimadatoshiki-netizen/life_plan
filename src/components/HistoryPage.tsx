import { useStore } from '../state/store.tsx'
import { Card } from './ui.tsx'

export function HistoryPage() {
  const data = useStore().data
  if (!data) return null
  return (
    <div className="grid gap-3">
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
      <Card title="シナリオの履歴">
        <p className="text-sm">修正案を残すと、上の記録に理由が出ます。当初計画と最新予測の別履歴はまだありません。</p>
      </Card>
    </div>
  )
}

function formatWhen(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
