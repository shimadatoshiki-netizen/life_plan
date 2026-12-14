import { useState } from 'react'
import { formatSignedYen, formatYen } from '../domain/money.ts'
import { effectiveChanges, isOneTimeChange, type AppliedScenarioPart } from '../domain/scenarioParts.ts'
import { scenarioReference } from '../engine/decisionPreview.ts'
import { useStore } from '../state/store.tsx'
import { Button, Card, Notice } from './ui.tsx'

export function ScenarioParts({ parts, scenarioId }: { parts: AppliedScenarioPart[]; scenarioId: string }) {
  const store = useStore()
  const [pending, setPending] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const latest = store.data ? scenarioReference(store.data, scenarioId) : null
  const cancel = async (id: string) => {
    setCancelling(true)
    const error = await store.cancelScenarioPart(id)
    setNotice(error ?? 'この部品の反映を取り消しました。')
    setCancelling(false)
    if (!error) setPending(null)
  }
  return (
    <Card title="修正案の変更部品">
      {notice ? <div className="mb-3"><Notice>{notice}</Notice></div> : null}
      {parts.length ? <ul className="grid gap-2">
        {parts.map((part) => (
          <li key={part.id} className="min-w-0 rounded-lg border border-[var(--line)] p-3 text-sm">
            <h3 className="font-semibold break-words">{part.title}</h3>
            <p className="text-sm muted">{part.cancelledAt ? '取消済み' : part.mode === 'cash' ? '反映済み・未実行' : '前提メモ・試算対象外'}</p>
            {part.copiedAt ? <p className="text-sm muted">元の承認を引き継いだ部品　複製 {new Date(part.copiedAt).toLocaleString('ja-JP')}</p> : null}
            {!part.cancelledAt && latest && (
              latest.month !== part.basis.month || latest.income !== part.basis.income
              || latest.living !== part.basis.living || latest.investment !== part.basis.investment
              || latest.expectedReturnBps !== part.basis.expectedReturnBps || latest.cash !== part.basis.opening.cash
            ) ? <p className="mt-1 text-sm muted">現在の試算基準は承認時点から変わっています。</p> : null}
            <ul className="my-2 grid gap-1">
              {effectiveChanges(part).map((change) => (
                <li key={change.target}>
                  {isOneTimeChange(change) ? '一時追加' : change.operation === 'add' ? '月額を追加' : change.itemReplacement ? '月額を置換' : '継続費用・手取りの変更'}　
                  {change.label}　{change.itemReplacement ? <>{formatYen(change.itemReplacement.baseline)} → {formatYen(change.itemReplacement.replacement)}（差額） </> : null}{change.change === null ? '未確認' : formatSignedYen(change.change)}　
                  {isOneTimeChange(change) ? change.start : `${change.start} 〜 ${change.end ?? '終了時期未定'}`}
                </li>
              ))}
            </ul>
            {part.scheduleShift ? <p className="text-sm muted">複製案で適用時期を{part.scheduleShift.months}か月調整済み</p> : null}
            <details className="my-2">
              <summary className="cursor-pointer">承認時点の条件と記録</summary>
              <div className="mt-2 grid gap-1">
                <p>承認　{new Date(part.approvedAt).toLocaleString('ja-JP')}</p>
                {part.cancelledAt ? <p>取消　{new Date(part.cancelledAt).toLocaleString('ja-JP')}</p> : null}
                <p>基準　{part.basis.source}・{part.basis.month}・計算版 {part.basis.calculationVersion}</p>
                <p>手取り {part.basis.income === null ? '未確認' : formatYen(part.basis.income)} ／ 生活費 {part.basis.living === null ? '未確認' : formatYen(part.basis.living)} ／ 積立 {part.basis.investment === null ? '未確認' : formatYen(part.basis.investment)} ／ 年利 {part.basis.expectedReturnBps / 100}%</p>
                {part.comparison ? <p>{part.comparison.month} の月末　現金 {formatYen(part.comparison.cashBefore)} → {formatYen(part.comparison.cashAfter)} ／ 純資産 {formatYen(part.comparison.netBefore)} → {formatYen(part.comparison.netAfter)}</p> : null}
                {part.time ? <p>時間　{part.time.before ?? '未確認'} → {part.time.after ?? '未確認'} {part.time.unit}</p> : null}
                {part.notes ? <p className="whitespace-pre-wrap break-words">{part.notes}</p> : null}
              </div>
            </details>
            <div className="flex flex-wrap gap-2">
              {part.eventId ? <Button onClick={() => document.getElementById(`event-${part.eventId}`)?.focus()}>元のイベントを見る</Button> : <a className="btn" href={`#/scenario?preview=${encodeURIComponent(part.decisionId ?? '')}&plan=${encodeURIComponent(scenarioId)}`}>元の意思決定を見る</a>}
              {!part.cancelledAt && pending !== part.id ? <Button disabled={cancelling} onClick={() => setPending(part.id)}>反映を取り消す</Button> : null}
            </div>
            {pending === part.id && !part.cancelledAt ? (
              <div className="mt-2 rounded-lg border border-[var(--line)] p-2">
                <p className="mb-2">この部品だけを修正案の試算から外します。承認履歴と元の記録は残ります。</p>
                <div className="flex flex-wrap gap-2">
                  <Button tone="primary" disabled={cancelling} onClick={() => { void cancel(part.id) }}>この部品を取り消す</Button>
                  <Button disabled={cancelling} onClick={() => setPending(null)}>やめる</Button>
                </div>
              </div>
            ) : null}
          </li>
        ))}
      </ul> : <p className="text-sm muted">反映済みの部品はありません。</p>}
    </Card>
  )
}
