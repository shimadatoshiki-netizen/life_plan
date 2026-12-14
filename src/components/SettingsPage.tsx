import { useState } from 'react'
import { assetsToCsv, cashflowToCsv } from '../domain/csv.ts'
import { isAge, type Interest } from '../domain/onboarding.ts'
import { useStore } from '../state/store.tsx'
import { BackupControls } from './BackupControls.tsx'
import { InterestPicker } from './Onboarding.tsx'
import { Button, Card, Field, Notice, downloadText } from './ui.tsx'

export function SettingsPage() {
  const store = useStore()
  const data = store.data
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  if (!data) return null

  const replace = () => {
    if (!pending) return
    const error = store.loadEmpty()
    if (error) {
      setNotice(error)
      return
    }
    window.location.replace('#/home')
    window.scrollTo(0, 0)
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
      <ProfileSettings />
      <Card title="バックアップ">
        <p className="text-sm">データはこのブラウザだけにあります。外部には送信しません。</p>
        <BackupControls />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => downloadText(`assets-${stamp()}.csv`, assetsToCsv(data.assets), 'text/csv')}>資産を CSV で書き出す</Button>
          <Button onClick={() => downloadText(`cashflow-${stamp()}.csv`, cashflowToCsv(data.items), 'text/csv')}>収支を CSV で書き出す</Button>
        </div>
      </Card>
      <details className="card p-4">
        <summary className="cursor-pointer text-sm font-semibold">記録を初期化する</summary>
        <p className="mt-3 text-sm">このブラウザの資産・収支・判断・シナリオなどの記録を空にして、最初の開始画面に戻ります。残したい記録は先に上の「バックアップ」から書き出してください。</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {pending ? <>
            <Button tone="primary" onClick={replace}>確認して初期化する</Button>
            <Button onClick={() => setPending(false)}>やめる</Button>
          </> : <Button onClick={() => setPending(true)}>初期化を確認</Button>}
        </div>
      </details>
      <Card title="世帯の記録">
        <p className="text-sm">ホームの表示範囲で世帯を選ぶと、その枠は空になります。資産と収支の保存は個人のままです。サイズ、期間、グラフと表の切替はホームの表示で保存します。</p>
      </Card>
    </div>
  )
}

function ProfileSettings() {
  const store = useStore()
  const saved = store.data?.onboarding
  const [age, setAge] = useState(() => saved?.status === 'completed' ? String(saved.age ?? '') : '')
  const [interests, setInterests] = useState<Interest[]>(() => saved?.status === 'completed' ? saved.interests : [])
  const [notice, setNotice] = useState('')
  return <details className="card p-4">
    <summary className="cursor-pointer text-sm font-semibold">プロフィール・関心テーマ</summary>
    <form className="mt-3 grid gap-3" onSubmit={(event) => {
      event.preventDefault()
      const input = age.trim().normalize('NFKC')
      const value = !input ? null : /^\d+$/.test(input) ? Number(input) : undefined
      if (!isAge(value)) { setNotice('年齢は0〜130の整数で入力してください。'); return }
      setNotice(store.saveProfile(value, interests) ?? '更新しました。')
    }}>
      <div className="max-w-[14rem]"><Field label="年齢（任意）"><input className="field" inputMode="numeric" maxLength={3} value={age}
        onChange={(event) => setAge(event.currentTarget.value)} /></Field></div>
      <InterestPicker value={interests} onChange={setInterests} />
      {notice ? <Notice>{notice}</Notice> : null}
      <div><Button tone="primary" type="submit">プロフィールを保存</Button></div>
    </form>
  </details>
}

function stamp(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}${month}${day}`
}
