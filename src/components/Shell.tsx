import { useEffect, useState } from 'react'
import { useStore } from '../state/store.tsx'
import { Brand } from './Brand.tsx'
import { BackupControls } from './BackupControls.tsx'
import { DecisionFlow } from './DecisionFlow.tsx'
import { DecisionPreviewPage } from './DecisionPreviewPage.tsx'
import { decisionTheme } from '../domain/decisionThemes.ts'
import { AnalysisPage } from './AnalysisPage.tsx'
import { AssetPage } from './AssetPage.tsx'
import { CashflowPage } from './CashflowPage.tsx'
import { HistoryPage } from './HistoryPage.tsx'
import { HomePage } from './HomePage.tsx'
import { ScenarioPage } from './ScenarioPage.tsx'
import { SettingsPage } from './SettingsPage.tsx'
import { Button, Notice } from './ui.tsx'

const ROUTES = [
  ['home', 'ホーム'],
  ['assets', '資産'],
  ['cashflow', '収支'],
  ['scenario', 'シナリオ'],
  ['analysis', '分析'],
  ['history', '履歴'],
  ['settings', '設定'],
] as const

type RouteId = (typeof ROUTES)[number][0]

function parseRoute(hash: string): RouteId {
  const name = hash.replace(/^#\/?/, '').split(/[?#]/)[0]
  const found = ROUTES.find(([id]) => id === name)
  return found ? found[0] : 'home'
}

export function Shell() {
  const store = useStore()
  const [hash, setHash] = useState(() => window.location.hash)
  const route = parseRoute(hash)
  const query = new URLSearchParams(hash.split('?')[1])

  useEffect(() => {
    const onHash = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  if (!store.booted) {
    return <p className="p-6 text-sm muted">読み込み中</p>
  }

  if (!store.data) {
    return (
      <main className="mx-auto grid min-h-dvh max-w-lg content-center gap-4 px-4 py-10">
        <Brand />
        <p>いまの資産と毎月の出入りを、このブラウザの中だけに記録します。外部へは送りません。</p>
        {store.invalid ? (
          <>
            <Notice>{store.storageNotice}</Notice>
            <BackupControls />
          </>
        ) : (
          <p className="text-sm muted">初回はサンプルで画面を確かめるか、空の状態から自分の数字を入れられます。</p>
        )}
        {store.invalid ? null : (
          <div className="flex flex-wrap gap-2">
            <Button tone="primary" onClick={store.startSample}>サンプルで試す</Button>
            <Button onClick={store.startEmpty}>空ではじめる</Button>
          </div>
        )}
      </main>
    )
  }

  const data = store.data
  const previewId = query.get('preview')
  const previewDecision = data.decisions.find(({ id }) => id === previewId)
  const previous = data.decisions.find(({ id }) => id === query.get('review'))
  const theme = decisionTheme(previous?.comparison.themeId ?? query.get('decision'))
  return (
    <div className="mx-auto min-h-dvh max-w-6xl px-4 py-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Brand />
        <div className="flex items-center gap-2">
          <span className="badge">{data.dataset === 'sample' ? 'サンプルデータ' : '実データ'}</span>
          <Button onClick={() => store.setTheme(data.theme === 'dark' ? 'light' : 'dark')}>
            {data.theme === 'dark' ? 'ライト' : 'ダーク'}
          </Button>
        </div>
      </header>
      <nav className="nav mt-4" aria-label="画面">
        {ROUTES.map(([id, label]) => (
          <a key={id} href={`#/${id}`} aria-current={route === id ? 'page' : undefined}>
            {label}
          </a>
        ))}
      </nav>
      <main className="mt-5" key={data.dataset}>
        {store.storageNotice ? <Notice>{store.storageNotice}</Notice> : null}
        {route === 'home' ? <HomePage /> : null}
        {route === 'assets' ? <AssetPage /> : null}
        {route === 'cashflow' ? <CashflowPage /> : null}
        {route === 'scenario' && previewId !== null ? (previewDecision
          ? <DecisionPreviewPage key={`${previewDecision.id}:${query.get('plan') ?? ''}`} data={data} decision={previewDecision} preferred={query.get('plan') ?? undefined} />
          : <p className="text-sm">判断が見つかりません。 <a className="underline" href="#/history">履歴を開く</a></p>) : null}
        {route === 'scenario' && previewId === null ? theme
          ? <DecisionFlow key={previous?.id ?? `${theme.id}:${query.get('topic') ?? ''}`} theme={theme} previous={previous} initialTopic={query.get('topic') ?? undefined} />
          : <ScenarioPage selectedId={query.get('plan') ?? undefined} /> : null}
        {route === 'analysis' ? <AnalysisPage /> : null}
        {route === 'history' ? <HistoryPage /> : null}
        {route === 'settings' ? <SettingsPage /> : null}
      </main>
      <footer className="mt-8 pb-6 text-xs muted">
        シナリオは、いまの資産と通常月からの試算です。年金等を含む手取りと物価上昇は、分析で手動設定できます。税制・為替の詳細は未対応です。
      </footer>
    </div>
  )
}
