import { useEffect, useState } from 'react'
import { useStore } from '../state/store.tsx'
import { AnalysisPage } from './AnalysisPage.tsx'
import { AssetPage } from './AssetPage.tsx'
import { CashflowPage } from './CashflowPage.tsx'
import { HistoryPage } from './HistoryPage.tsx'
import { HomePage } from './HomePage.tsx'
import { ScenarioPage } from './ScenarioPage.tsx'
import { SettingsPage } from './SettingsPage.tsx'
import { Button } from './ui.tsx'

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
  const [route, setRoute] = useState<RouteId>(() => parseRoute(window.location.hash))

  useEffect(() => {
    const onHash = () => setRoute(parseRoute(window.location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  if (!store.booted) {
    return <p className="p-6 text-sm muted">読み込み中</p>
  }

  if (!store.data) {
    return (
      <main className="mx-auto grid min-h-dvh max-w-lg content-center gap-4 px-4 py-10">
        <p className="text-sm muted">個人の資産と収支</p>
        <h1 className="text-3xl font-semibold">資産プラン</h1>
        <p>いまの資産と毎月の出入りを、このブラウザの中だけに記録します。外部へは送りません。</p>
        {store.invalid ? (
          <p className="text-sm bad">保存データを読めませんでした。このまま始めると、そのデータは置き換わります。</p>
        ) : (
          <p className="text-sm muted">初回はサンプルで画面を確かめるか、空の状態から自分の数字を入れられます。</p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button tone="primary" onClick={store.startSample}>サンプルで試す</Button>
          <Button onClick={store.startEmpty}>空ではじめる</Button>
        </div>
      </main>
    )
  }

  const data = store.data
  return (
    <div className="mx-auto min-h-dvh max-w-6xl px-4 py-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs muted">個人の資産と収支</p>
          <h1 className="text-xl font-semibold">資産プラン</h1>
        </div>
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
        {route === 'home' ? <HomePage /> : null}
        {route === 'assets' ? <AssetPage /> : null}
        {route === 'cashflow' ? <CashflowPage /> : null}
        {route === 'scenario' ? <ScenarioPage /> : null}
        {route === 'analysis' ? <AnalysisPage /> : null}
        {route === 'history' ? <HistoryPage /> : null}
        {route === 'settings' ? <SettingsPage /> : null}
      </main>
      <footer className="mt-8 pb-6 text-xs muted">
        シナリオは、いまの資産と通常月からの試算です。分析は記録との差を出し、点数は付けません。税金、年金、価格、為替は計算に入れていません。
      </footer>
    </div>
  )
}
