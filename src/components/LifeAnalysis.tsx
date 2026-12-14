import { useState, type FormEvent } from 'react'
import { AXES, AXIS_LABEL } from '../domain/decision.ts'
import { formatSignedYen, formatYen, parseYen } from '../domain/money.ts'
import type { AppData } from '../domain/types.ts'
import { estimateFixedLoan, planningCheck, type LifeAssumptions } from '../engine/planningChecks.ts'
import { Button, Card, Field } from './ui.tsx'

const topics = ['収入源が変わったら', '移動や世話に使う時間を見直したい', '住まいを支える条件が変わったら']
const axisIdeas = ['使える資金と固定費', '自由に使える時間と休める時間', '守りたい条件と手放せる条件', '今しか試せないことと、後から取り戻せること']

export function LifeAnalysis({ data }: { data: AppData }) {
  const [settings, setSettings] = useState<LifeAssumptions>({ incomeReduction: 0, inflationPercent: 0 })
  const [time, setTime] = useState<number | null>()
  const [loan, setLoan] = useState<ReturnType<typeof estimateFixedLoan>>()
  const [notice, setNotice] = useState('')
  const result = planningCheck(data, settings)
  const recalculate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const reduction = String(values.get('reduction'))
    const retirementMonth = String(values.get('retirement')) || undefined
    const pension = String(values.get('pension'))
    const amount = reduction ? parseYen(reduction) : 0
    const afterRetirement = pension ? parseYen(pension) : undefined
    if (amount === null || afterRetirement === null) { setNotice('手取りの条件を確認してください。'); return }
    setNotice('')
    setSettings({ incomeReduction: amount, inflationPercent: Number(values.get('inflation')), retirementMonth, afterRetirement })
  }
  return <>
    <Card title="生活を支える条件と見直し">
      <p className="text-sm">先に変わりそうな条件を一つ選び、頼れる代替手段や、小さく試して戻せる案を考えます。</p>
      <dl className="my-3 grid gap-2 text-sm sm:grid-cols-2">{AXES.map((axis, i) =>
        <div key={axis}><dt className="font-medium">{AXIS_LABEL[axis]}</dt><dd className="muted">{axisIdeas[i]}</dd></div>)}</dl>
      <details className="my-3 text-sm">
        <summary className="cursor-pointer">週の時間の余裕を考える</summary>
        <form className="mt-2 grid gap-2 sm:grid-cols-2" onSubmit={(event) => {
          event.preventDefault()
          const fields = new FormData(event.currentTarget)
          const base = Number(fields.get('available'))
          const used = Number(fields.get('committed'))
          setTime(base <= 168 && used <= 168 ? base - used : null)
        }}>
          <Field label="週に使える時間（時間）"><input className="field" name="available" type="number" min={0} max={168} step={0.5} required /></Field>
          <Field label="仕事・移動・世話などに使う時間（時間）"><input className="field" name="committed" type="number" min={0} max={168} step={0.5} required /></Field>
          <div><Button type="submit">週の差を確認</Button></div>
        </form>
        {time === null ? <p>入力した時間を確認してください。</p> : time !== undefined ? <p>入力した条件での余裕　{time}時間／週</p> : null}
      </details>
      <div className="flex flex-wrap gap-2">{topics.map((topic) => <a className="btn" key={topic}
        href={`#/scenario?decision=free&topic=${encodeURIComponent(topic)}`}>{topic}</a>)}</div>
    </Card>
    <Card title="手取り・支出の余裕とストレス試算">
      <p className="text-sm muted">現状の基準からの10年間の簡易試算です。物価上昇は生活費に適用します。年金などは税・社会保険控除後の月額を手動で入力します。</p>
      <form onSubmit={recalculate} className="my-3 grid gap-2 sm:grid-cols-2">
        <Field label="月の手取り減少額（円）"><input className="field" name="reduction" type="number" min={0} step={1} /></Field>
        <Field label="生活費の物価上昇率（年%）"><input className="field" name="inflation" type="number" min={0} max={20} step={0.1} /></Field>
        <Field label="退職等で手取りが変わる年月"><input className="field" name="retirement" type="month" /></Field>
        <Field label="変更後の月間手取り・年金等の合計（円）"><input className="field" name="pension" type="number" min={0} step={1} /></Field>
        <div><Button type="submit">条件を試算する</Button></div>
      </form>
      {notice ? <p role="status">{notice}</p> : null}
      {'reason' in result ? <p>未試算　{result.reason}</p> : <div className="grid gap-1 text-sm">
        <p>現在の生活費と積立に必要な月間手取り　{formatYen(result.needed)}</p>
        <p>積立を維持した場合の許容生活費　{result.affordable === null ? '手取りが積立を下回っています' : formatYen(result.affordable)}</p>
        <p>設定後の最初の資金不足　{result.adjusted.points.find(({ cash }) => cash < 0)?.month ?? '期間内なし'}</p>
        <p>10年後の現金残高　現状 {formatYen(result.original.points.at(-1)!.cash)} ／ 設定後 {formatYen(result.adjusted.points.at(-1)!.cash)}
          {' '}（差 {formatSignedYen(result.adjusted.points.at(-1)!.cash - result.original.points.at(-1)!.cash)}）</p>
      </div>}
    </Card>
    <Card title="固定金利ローンの概算">
      <p className="text-sm muted">手数料・税・繰上返済を除く元利均等返済の参考値です。試算結果から資産やシナリオへ転記する場合は、ご自身の条件と通常月への織り込みを確認してください。</p>
      <form className="mt-3 grid gap-2 sm:grid-cols-3" onSubmit={(event) => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)
        setLoan(estimateFixedLoan(Number(values.get('principal')), Number(values.get('rate')), Number(values.get('years'))))
      }}>
        <Field label="残元本（円）"><input className="field" name="principal" type="number" min={0} step={1} required /></Field>
        <Field label="固定金利（年%）"><input className="field" name="rate" type="number" min={0} max={20} step={0.01} required /></Field>
        <Field label="返済年数"><input className="field" name="years" type="number" min={1} max={50} step={1} required /></Field>
        <div><Button type="submit">返済額を概算する</Button></div>
      </form>
      {loan === null ? <p className="text-sm">この条件では試算できません。</p> : loan
        ? <p className="mt-2 text-sm">月額 約{formatYen(loan.monthly)} ／ 総額 約{formatYen(loan.total)}</p> : null}
    </Card>
  </>
}
