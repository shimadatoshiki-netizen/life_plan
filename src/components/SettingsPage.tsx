import { useState } from 'react'
import { assetsToCsv, cashflowToCsv } from '../domain/csv.ts'
import { useStore } from '../state/store.tsx'
import { BackupControls } from './BackupControls.tsx'
import { Button, Card, Notice, downloadText } from './ui.tsx'

export function SettingsPage() {
  const store = useStore()
  const data = store.data
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState<'sample' | 'empty' | null>(null)
  if (!data) return null

  const replace = () => {
    if (!pending) return
    const error = pending === 'sample' ? store.loadSample() : store.loadEmpty()
    if (error) {
      setNotice(error)
      return
    }
    setPending(null)
    setNotice(pending === 'sample' ? 'サンプルデータに置き換えました' : '空の実データにしました')
  }

  return (
    <div className="grid gap-3">
      {notice ? <Notice>{notice}</Notice> : null}
      <Card title="表示">
        <p className="text-sm">いまは{data.theme === 'dark' ? 'ダーク' : 'ライト'}です。</p>
        <div className="mt-3">
          <Button onClick={() => store.setTheme(data.theme === 'dark' ? 'light' : 'dark')}>
            {data.theme === 'dark' ? 'ライトにする' : 'ダークにする'}
          </Button>
        </div>
      </Card>
      <Card title="サンプルと実データ">
        <p className="text-sm">いまは{data.dataset === 'sample' ? 'サンプルデータ' : '実データ'}です。入れ替えると、いまの資産・収支・判断・イベント・シナリオ・採用計画・実行の記録が置き換わります。テーマは残します。</p>
        {pending ? (
          <div className="mt-3 grid gap-2">
            <p className="text-sm">先に JSON を書き出してから置き換えてください。</p>
            <div className="flex gap-2">
              <Button tone="primary" onClick={replace}>{pending === 'sample' ? 'サンプルで置き換える' : '空にする'}</Button>
              <Button onClick={() => setPending(null)}>やめる</Button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => setPending('sample')}>サンプルを読み込む</Button>
            <Button onClick={() => setPending('empty')}>空の実データにする</Button>
          </div>
        )}
      </Card>
      <Card title="バックアップ">
        <p className="text-sm">データはこのブラウザだけにあります。外部には送信しません。</p>
        <BackupControls />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => downloadText(`assets-${stamp()}.csv`, assetsToCsv(data.assets), 'text/csv')}>資産を CSV で書き出す</Button>
          <Button onClick={() => downloadText(`cashflow-${stamp()}.csv`, cashflowToCsv(data.items), 'text/csv')}>収支を CSV で書き出す</Button>
        </div>
      </Card>
      <Card title="世帯の記録">
        <p className="text-sm">ホームの表示範囲で世帯を選ぶと、その枠は空になります。資産と収支の保存は個人のままです。サイズ、期間、グラフと表の切替はホームの表示で保存します。</p>
      </Card>
    </div>
  )
}

function stamp(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}${month}${day}`
}
