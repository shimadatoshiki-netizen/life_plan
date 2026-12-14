import { useState } from 'react'
import { useStore } from '../state/store.tsx'
import { Button, Notice, downloadText } from './ui.tsx'

export function BackupControls({ onImported }: { onImported?: () => void } = {}) {
  const store = useStore()
  const [pending, setPending] = useState<{ name: string; text: string } | null>(null)
  const [restore, setRestore] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7 | null>(null)
  const [notice, setNotice] = useState('')
  const original = store.exportJson()
  const legacy = store.legacyBackup
  const v2 = store.v2Backup
  const v3 = store.v3Backup
  const v4 = store.v4Backup
  const v5 = store.v5Backup
  const v6 = store.v6Backup
  const v7 = store.v7Backup
  const date = new Date().toISOString().slice(0, 10)

  return (
    <div className="my-2 grid gap-3">
      {notice ? <Notice>{notice}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {original ? <Button onClick={() => downloadText(`prismapage-${date}.json`, original, 'application/json')}>
          {store.invalid ? '読み取れなかった原文を書き出す' : 'JSON を書き出す'}
        </Button> : null}
        {legacy !== null ? <Button onClick={() => downloadText(`prismapage-移行前-${date}.json`, legacy, 'application/json')}>移行前のJSONを書き出す</Button> : null}
        {v2 !== null ? <Button onClick={() => downloadText(`prismapage-v2-${date}.json`, v2, 'application/json')}>v2 の原文を書き出す</Button> : null}
        {v7 !== null ? <Button onClick={() => downloadText(`prismapage-v7-${date}.json`, v7, 'application/json')}>v7 の原文を書き出す</Button> : null}
        {v6 !== null ? <Button onClick={() => downloadText(`prismapage-v6-${date}.json`, v6, 'application/json')}>v6 の原文を書き出す</Button> : null}
        {v5 !== null ? <Button onClick={() => downloadText(`prismapage-v5-${date}.json`, v5, 'application/json')}>v5 の原文を書き出す</Button> : null}
        {v4 !== null ? <Button onClick={() => downloadText(`prismapage-v4-${date}.json`, v4, 'application/json')}>v4 の原文を書き出す</Button> : null}
        {v3 !== null ? <Button onClick={() => downloadText(`prismapage-v3-${date}.json`, v3, 'application/json')}>v3 の原文を書き出す</Button> : null}
      </div>
      <label className="grid gap-1 text-sm">
        <span className="muted">JSON を読み込む</span>
        <input className="text-sm" type="file" accept="application/json,.json" onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (!file) return
          setPending(null)
          void file.text().then((text) => {
            setPending({ name: file.name, text })
            setRestore(null)
            setNotice('')
          }).catch(() => setNotice('ファイルを読み取れませんでした。'))
        }} />
      </label>
      {pending ? (
        <div className="grid gap-2 rounded-lg border border-[var(--line)] p-3 text-sm">
          <p className="break-words">「{pending.name}」で現在のデータを置き換えます。必要な場合は先に現在のJSONを書き出してください。</p>
          <div className="flex flex-wrap gap-2">
            <Button tone="primary" onClick={() => {
              const error = store.importJson(pending.text)
              setNotice(error ?? 'JSONを読み込みました。')
              if (!error) { setPending(null); onImported?.() }
            }}>置き換えて読み込む</Button>
            <Button onClick={() => setPending(null)}>やめる</Button>
          </div>
        </div>
      ) : null}
      {restore !== null ? (
        <div className="grid gap-2 rounded-lg border border-[var(--line)] p-3 text-sm">
          <p>v{restore}の保存時点に戻ります。その後に保存した資産・収支・判断・イベント・反映部品・採用計画・実行記録は失われます。先に現在のJSONを書き出せます。</p>
          <div className="flex flex-wrap gap-2">
            <Button tone="primary" onClick={() => setNotice(store.restoreLegacy(restore) ?? '')}>移行前に戻す</Button>
            <Button onClick={() => setRestore(null)}>やめる</Button>
          </div>
        </div>
      ) : <div className="flex flex-wrap gap-2">
        {legacy ? <Button onClick={() => { setPending(null); setRestore(1) }}>移行前のデータを復元する</Button> : null}
        {v2 ? <Button onClick={() => { setPending(null); setRestore(2) }}>v2 のデータを復元する</Button> : null}
        {v7 ? <Button onClick={() => { setPending(null); setRestore(7) }}>v7 のデータを復元する</Button> : null}
        {v6 ? <Button onClick={() => { setPending(null); setRestore(6) }}>v6 のデータを復元する</Button> : null}
        {v5 ? <Button onClick={() => { setPending(null); setRestore(5) }}>v5 のデータを復元する</Button> : null}
        {v4 ? <Button onClick={() => { setPending(null); setRestore(4) }}>v4 のデータを復元する</Button> : null}
        {v3 ? <Button onClick={() => { setPending(null); setRestore(3) }}>v3 のデータを復元する</Button> : null}
      </div>}
    </div>
  )
}
