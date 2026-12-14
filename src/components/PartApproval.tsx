import { useState } from 'react'
import { formatYen } from '../domain/money.ts'
import type { PartPeriod } from '../domain/scenarioParts.ts'
import type { AppData } from '../domain/types.ts'
import { scenarioPath } from '../domain/scenarios.ts'
import { preparePart, type PartRequest } from '../engine/scenarioApproval.ts'
import { useStore } from '../state/store.tsx'
import { Button, Card, Field, Notice } from './ui.tsx'

export function PartApproval({ data, decisionId, period, confirmed, hasScenarios, scenarioId }: {
  data: AppData
  decisionId: string
  period: PartPeriod
  confirmed: boolean
  hasScenarios: boolean
  scenarioId: string | null
}) {
  const store = useStore()
  const [mode, setMode] = useState<PartRequest['mode']>('cash')
  const [reviewedToken, setReviewedToken] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  if (hasScenarios && !scenarioId && !saved) return (
    <Card title="シナリオへの反映">
      <p className="text-sm">反映する場合は、比較先で保存済みシナリオを選び、その条件で試算を確認してください。</p>
    </Card>
  )
  const name = data.scenarios.find(({ id }) => id === scenarioId)?.name
  const request: PartRequest = { decisionId, target: scenarioId ? 'revision' : 'create', scenarioId: scenarioId ?? undefined, mode, period, confirmedBaseline: confirmed }
  const targetLink = scenarioId ? scenarioPath(scenarioId) : '#/scenario'
  const prepared = preparePart(data, request)
  const current = 'part' in prepared ? prepared : null
  const approve = async () => {
    if (!current || reviewedToken === null || reviewedToken !== current.token || saving) return
    setSaving(true)
    const error = await store.approveScenarioPart(request, reviewedToken)
    setSaving(false)
    setReviewedToken(null)
    setNotice(error ?? '修正案に反映しました。')
    if (!error) setSaved(true)
  }
  return (
    <Card title="シナリオへの反映">
      {notice ? <div className="mb-3"><Notice>{notice}</Notice></div> : null}
      {saved ? <a className="btn inline-block" href={targetLink}>反映済みの部品を確認する</a> : (
        <div className="grid gap-3">
          <p className="text-sm break-words">反映先　{name ?? '新しい修正案（基準の条件で作成）'}</p>
          {!scenarioId ? <p className="text-sm muted">承認時に修正案と変更部品をまとめて保存します。</p> : null}
          <Field label="保存する内容">
            <select className="select" value={mode} onChange={(event) => {
              setMode(event.currentTarget.value === 'note' ? 'note' : 'cash')
              setReviewedToken(null)
            }}>
              <option value="cash">収支に反映する部品</option>
              <option value="note">前提メモ（試算には反映しない）</option>
            </select>
          </Field>
          {'reason' in prepared ? <p className="text-sm">{prepared.reason}</p> : null}
          {reviewedToken && current && reviewedToken === current.token ? (
            <div className="grid gap-2 rounded-lg border border-[var(--line)] p-3 text-sm">
              <h3 className="font-semibold">承認前の確認</h3>
              <p>{name ?? '新しい修正案'}に「{current.part.title}」を保存します。</p>
              {current.part.comparison ? (
                <div>
                  <p>{current.part.comparison.month} の月末</p>
                  <p>現金残高　{formatYen(current.part.comparison.cashBefore)} → {formatYen(current.part.comparison.cashAfter)}</p>
                  <p>純資産　{formatYen(current.part.comparison.netBefore)} → {formatYen(current.part.comparison.netAfter)}</p>
                </div>
              ) : <p>前提と未確認事項を残します。現金・純資産の試算には加えません。</p>}
              <div className="flex flex-wrap gap-2">
                <Button tone="primary" disabled={saving} onClick={() => { void approve() }}>承認して保存する</Button>
                <Button disabled={saving} onClick={() => setReviewedToken(null)}>確認をやめる</Button>
              </div>
            </div>
          ) : (
            <div>
              {reviewedToken ? <p className="mb-2 text-sm">条件が変更されました。もう一度確認してください。</p> : null}
              <Button disabled={!current || saving} onClick={() => {
                setNotice('')
                setReviewedToken(current?.token ?? null)
              }}>反映内容を確認する</Button>
              {prepared && 'reason' in prepared && /反映済み|重なります/.test(prepared.reason)
                ? <a className="ml-2 underline" href={targetLink}>反映済みの部品を確認する</a> : null}
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
