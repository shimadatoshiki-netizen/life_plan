import { useState } from 'react'
import { formatYen } from '../domain/money.ts'
import { effectiveChanges, forecastParts } from '../domain/scenarioParts.ts'
import { scenarioPath } from '../domain/scenarios.ts'
import { compositionPrompts, reviewCombination, type Composition } from '../engine/scenarioCombination.ts'
import { useStore } from '../state/store.tsx'
import { Button, Card, Field, Notice } from './ui.tsx'

export function ScenarioCombination({ scenarioId }: { scenarioId: string }) {
  const store = useStore()
  const [changes, setChanges] = useState<Composition>({})
  const [name, setName] = useState('')
  const [reviewed, setReviewed] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  if (!store.data) return null
  const parts = forecastParts(store.data, scenarioId)
  if (!parts.length) return null
  const preview = reviewCombination(store.data, scenarioId, changes)
  const update = (id: string, change: Composition[string]) => {
    setReviewed(null)
    setChanges((current) => {
      const next = { ...current }
      if (!change.excluded && change.shift === 0) delete next[id]
      else next[id] = change
      return next
    })
  }
  const save = async () => {
    if (!reviewed) return
    setBusy(true)
    const result = await store.saveCombination(scenarioId, name, changes, reviewed)
    setBusy(false)
    if ('error' in result) setNotice(result.error)
    else window.location.hash = scenarioPath(result.id)
  }
  return <Card title="組み合わせと実行時期">
    <details className="text-sm">
      <summary className="cursor-pointer">部品を外す・時期をずらして比べる</summary>
      <div className="mt-3 grid gap-3">
        {parts.map((part) => {
          const change = changes[part.id] ?? { excluded: false, shift: 0 }
          return <div key={part.id} className="rounded-lg border border-[var(--line)] p-3">
            <label className="flex items-center gap-2 font-medium break-words">
              <input type="checkbox" checked={!change.excluded} onChange={(event) => update(part.id, { ...change, excluded: !event.target.checked })} />
              {part.title}を含める
            </label>
            {effectiveChanges(part).map((condition) => <p key={condition.target} className="muted">{condition.label}　{condition.start}〜{condition.end ?? '終了時期未定'}</p>)}
            {part.mode === 'cash' ? <Field label={`${part.title}をずらす月数（前倒しは負数）`}>
              <input className="field" type="number" min={-120} max={120} step={1} value={change.shift || ''}
                disabled={change.excluded} onChange={(event) => update(part.id, { ...change, shift: Number(event.target.value) })} />
            </Field> : null}
          </div>
        })}
        {compositionPrompts(parts.filter((part) => !changes[part.id]?.excluded)).map((prompt) => <p key={prompt}>{prompt}</p>)}
        {notice ? <Notice>{notice}</Notice> : null}
        {Object.keys(changes).length && 'error' in preview ? <Notice>{preview.error}</Notice> : null}
        {'token' in preview ? <>
          <div className="grid gap-2 sm:grid-cols-2">{([{ label: '現在の案', result: preview.original }, { label: '組み合わせの試算', result: preview.adjusted }]).map(({ label, result }) =>
            <div key={label} className="rounded-lg border border-[var(--line)] p-3">
              <h3 className="font-semibold">{label}</h3>
              {'points' in result ? <>
                <p>最初の資金不足　{result.points.find(({ cash }) => cash < 0)?.month ?? '期間内なし'}</p>
                <p>現金の最低額　{formatYen(Math.min(...result.points.map(({ cash }) => cash)))}</p>
                <p>10年後の純資産　{formatYen(result.points.at(-1)!.net)}</p>
              </> : <p>未試算　{result.reason}</p>}
            </div>)}</div>
          <Field label="新しいシナリオ名"><input className="field" value={name} onChange={(event) => setName(event.target.value)} /></Field>
          <label className="flex gap-2"><input type="checkbox" checked={preview.token === reviewed}
            onChange={(event) => setReviewed(event.target.checked ? preview.token : null)} />部品の組み合わせと適用時期を確認しました</label>
          <div><Button tone="primary" disabled={busy || !name.trim() || reviewed !== preview.token} onClick={() => { void save() }}>別のシナリオとして保存</Button></div>
        </> : null}
      </div>
    </details>
  </Card>
}
