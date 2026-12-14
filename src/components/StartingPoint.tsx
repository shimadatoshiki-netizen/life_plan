import { useState } from 'react'
import { normalTemplate } from '../domain/cashflowTargets.ts'
import { parseYen } from '../domain/money.ts'
import { useStore } from '../state/store.tsx'
import { Button, Card, Field, Notice } from './ui.tsx'

export function StartingPoint() {
  const store = useStore()
  const [notice, setNotice] = useState('')
  if (!store.data) return null
  const cashUnset = !store.data.assets.length && !store.data.snapshots.length
  const templateUnset = !normalTemplate(store.data.templates)
  if (!cashUnset && !templateUnset) return null
  return <Card title="現在地を入力する">
    <div className="grid gap-3 text-sm">
      <p className="muted">未確認の金額は空欄、確認できている0円は0と入力します。収支は通常月の前提として保存します。</p>
      {notice ? <Notice>{notice}</Notice> : null}
      <form className="grid gap-2 sm:grid-cols-2" onSubmit={(event) => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)
        const value = (key: string) => parseYen(String(values.get(key) ?? ''))
        setNotice(store.saveStartingPoint({ confirmed: values.get('precision') === 'confirmed', cash: value('cash'),
          income: value('income'), living: value('living'), investment: value('investment') }) ?? '現在地を登録しました。')
      }}>
        {cashUnset ? <Field label="現金とすぐ使える預金の合計（円）"><input className="field" name="cash" type="number" min={0} step={1} /></Field> : null}
        {templateUnset ? <>
          <Field label="月の手取り（円）"><input className="field" name="income" type="number" min={0} step={1} /></Field>
          <Field label="月の生活費（円）"><input className="field" name="living" type="number" min={0} step={1} /></Field>
          <Field label="月の積立・投資（円）"><input className="field" name="investment" type="number" min={0} step={1} /></Field>
        </> : null}
        <Field label="入力した金額の確かさ"><select className="select" name="precision"><option value="estimate">概算</option><option value="confirmed">確定</option></select></Field>
        <div className="self-end"><Button type="submit" tone="primary">現在地を登録</Button></div>
      </form>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        <a className="underline" href="#/assets">資産の内訳を入力</a>
        <a className="underline" href="#/cashflow">収入・支出の明細を入力</a>
      </div>
    </div>
  </Card>
}
