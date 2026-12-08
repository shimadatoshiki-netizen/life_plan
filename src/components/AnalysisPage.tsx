import { Card } from './ui.tsx'

const checks = [
  '生活防衛資金が何か月分か',
  '固定費と変動費の割合',
  '資産形成余力',
  '資産の偏り',
  '目標との差',
  '収入が減ったときの耐性',
  '相場が下がったときの耐性',
  '将来の資金不足',
  '計画と実績の差',
]

const ideas = [
  '固定費を月1万円減らす',
  '投資・積立額を変える',
  '現金を増やす',
  '将来の出費の時期をずらす',
  '収入を増やす',
  '資産配分を変える',
]

export function AnalysisPage() {
  return (
    <div className="grid gap-3">
      <Card title="分析・改善は未実装です">
        <p>健康診断、リスクの判定、改善した場合の金額はまだ出しません。提案で実績や計画を書き換えることもありません。</p>
        <p className="mt-2 text-sm muted">
          ホームの生活防衛資金は、すぐ使える資産を生活費で割った月数です。ここでの診断結果ではありません。
        </p>
      </Card>
      <Card title="Phase 3 で見る項目">
        <ul className="grid gap-2 text-sm">
          {checks.map((item) => (
            <li key={item} className="flex items-center justify-between gap-3">
              <span>{item}</span>
              <span className="badge">未実装</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="改善策の構想">
        <p className="mb-3 text-sm">実行したあとの短期、中期、長期と、現金不足や生活水準への影響を比べる予定です。効果の金額は計算していません。</p>
        <ul className="grid gap-2 text-sm">
          {ideas.map((item) => (
            <li key={item} className="flex items-center justify-between gap-3">
              <span>{item}</span>
              <span className="badge">未実装</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm muted">ワンクリックでシナリオの修正案に足す操作も Phase 3 です。シナリオ自体がまだありません。</p>
      </Card>
    </div>
  )
}
