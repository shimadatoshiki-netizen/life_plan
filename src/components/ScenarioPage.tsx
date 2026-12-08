import { PART_CATEGORY_LABEL, PART_EXAMPLES, FREQUENCY_LABEL } from '../domain/labels.ts'
import type { ScenarioPartCategory } from '../domain/types.ts'
import { Card } from './ui.tsx'

const categories = Object.keys(PART_CATEGORY_LABEL) as ScenarioPartCategory[]

export function ScenarioPage() {
  return (
    <div className="grid gap-3">
      <Card title="シナリオは未実装です">
        <p>将来の資産、収入、支出はまだ計算していません。この画面に予測の金額やグラフはありません。</p>
        <p className="mt-2 text-sm muted">
          税制、年金、物価の注記も、試算結果が無いため出していません。計算の決まりは docs/SPEC.md にあり、画面からは呼びません。
        </p>
      </Card>
      <Card title="Phase 2 で作る流れ">
        <ol className="grid list-decimal gap-1 pl-5 text-sm">
          <li>シナリオ名を付ける</li>
          <li>部品を選んで足す</li>
          <li>金額と時期を変える</li>
          <li>現状維持と比べる</li>
          <li>当初計画、最新予測、修正案を残す</li>
        </ol>
        <p className="mt-3 text-sm muted">部品のチェックを外して、その出来事を除いた場合を見る操作も Phase 2 です。</p>
      </Card>
      <Card title="部品の種類">
        <ul className="grid gap-3">
          {categories.map((category) => (
            <li key={category}>
              <p className="font-medium">{PART_CATEGORY_LABEL[category]} <span className="badge">未実装</span></p>
              <p className="text-sm muted">{PART_EXAMPLES[category]}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm muted">
          共通の設定にする予定なのは、名称、開始、終了、金額、収入・支出・資産移動、頻度（{FREQUENCY_LABEL.once}、{FREQUENCY_LABEL.monthly}、{FREQUENCY_LABEL.yearly}）、増減率、有効と無効、メモ、出典です。
        </p>
      </Card>
      <Card title="比較したい項目">
        <ul className="grid gap-1 text-sm">
          <li>5年後、10年後、20年後、30年後の資産 <span className="badge">未実装</span></li>
          <li>年齢別の資産推移 <span className="badge">未実装</span></li>
          <li>毎月の余剰、現金残高、収入と支出 <span className="badge">未実装</span></li>
          <li>大きな出費と資金不足の時期、目標に達する時期 <span className="badge">未実装</span></li>
          <li>現状維持、当初計画、最新予測、修正案 <span className="badge">未実装</span></li>
        </ul>
      </Card>
    </div>
  )
}
