import { useState } from 'react'
import { totals } from '../domain/aggregate.ts'
import { createId } from '../domain/ids.ts'
import { ACCOUNT_LABEL, ACCOUNT_SYSTEMS, ASSET_CATEGORIES, CATEGORY_LABEL, LIQUIDITIES, LIQUIDITY_LABEL } from '../domain/labels.ts'
import { parseYen } from '../domain/money.ts'
import { todayIso } from '../domain/months.ts'
import type { AccountSystem, Asset, AssetCategory, Liquidity } from '../domain/types.ts'
import { useStore } from '../state/store.tsx'
import { Button, Card, Field, Money, Notice } from './ui.tsx'

interface AssetForm {
  id: string
  name: string
  category: AssetCategory
  accountSystem: AccountSystem
  institution: string
  balance: string
  acquisitionCost: string
  marketValue: string
  liquidity: Liquidity
  withdrawalNote: string
  updatedOn: string
  mode: 'create' | 'edit'
}

export function AssetPage() {
  const store = useStore()
  const data = store.data
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState<AssetForm | null>(null)
  const [bulk, setBulk] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)
  if (!data) return null
  const figure = totals(data.assets)
  const categorySum = figure.byCategory.reduce((sum, group) => sum + group.amount, 0)
  const accountSum = figure.byAccount.reduce((sum, group) => sum + group.amount, 0)
  const ordered = [...data.assets].sort((a, b) => {
    if (a.category === 'liability' && b.category !== 'liability') return 1
    if (b.category === 'liability' && a.category !== 'liability') return -1
    return b.marketValue - a.marketValue
  })

  const openCreate = () => {
    setBulk(false)
    setForm({
      id: createId(),
      name: '',
      category: 'ordinary_deposit',
      accountSystem: 'general',
      institution: '',
      balance: '',
      acquisitionCost: '',
      marketValue: '',
      liquidity: 'immediate',
      withdrawalNote: '',
      updatedOn: todayIso(),
      mode: 'create',
    })
  }

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card><p className="text-xs muted">総資産</p><p className="num text-xl font-semibold"><Money value={figure.assets} /></p></Card>
        <Card><p className="text-xs muted">負債</p><p className="num text-xl font-semibold"><Money value={figure.liabilities} /></p></Card>
        <Card><p className="text-xs muted">純資産</p><p className="num text-xl font-semibold"><Money value={figure.net} /></p></Card>
        <Card><p className="text-xs muted">すぐ使える資産</p><p className="num text-xl font-semibold"><Money value={figure.liquid} /></p></Card>
      </div>
      <Card>
        <p className="text-sm">
          NISA <Money value={figure.nisa} />、iDeCo <Money value={figure.ideco} /> は口座の内訳です。総資産 <Money value={figure.assets} /> に含まれており、別には足していません。
        </p>
        <p className="mt-2 text-sm muted">
          種類別の合計 <Money value={categorySum} />、口座制度別の合計 <Money value={accountSum} />。どちらも総資産と一致しています。
        </p>
      </Card>
      {notice ? <Notice>{notice}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        <Button tone="primary" onClick={openCreate}>資産を追加</Button>
        <Button onClick={() => { setForm(null); setBulk((value) => !value) }}>{bulk ? '一覧に戻る' : '評価額を一括更新'}</Button>
      </div>
      {form ? <AssetEditor form={form} setForm={setForm} onClose={() => setForm(null)} onNotice={setNotice} /> : null}
      {bulk ? <BulkEditor onNotice={setNotice} onClose={() => setBulk(false)} /> : null}
      <Card title="資産と負債">
        {ordered.length === 0 ? <p className="text-sm muted">まだ登録がありません。</p> : null}
        <ul className="grid gap-3">
          {ordered.map((asset) => (
            <li key={asset.id} className="grid gap-2 border-b border-[var(--line)] pb-3 md:grid-cols-[1fr_auto] md:items-center">
              <div>
                <p className="font-medium">{asset.name}</p>
                <p className="text-sm muted">
                  {CATEGORY_LABEL[asset.category]} · {ACCOUNT_LABEL[asset.accountSystem]}
                  {asset.institution ? ` · ${asset.institution}` : ''} · {LIQUIDITY_LABEL[asset.liquidity]} · 更新 {asset.updatedOn}
                </p>
                {asset.withdrawalNote ? <p className="text-sm">{asset.withdrawalNote}</p> : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="num text-lg font-semibold"><Money value={asset.marketValue} /></p>
                <Button onClick={() => { setBulk(false); setForm(toForm(asset)) }}>編集</Button>
                {pendingDelete === asset.id ? (
                  <>
                    <Button tone="primary" onClick={() => {
                      const error = store.removeAsset(asset.id)
                      setNotice(error ?? `「${asset.name}」を削除しました`)
                      setPendingDelete(null)
                    }}>削除する</Button>
                    <Button onClick={() => setPendingDelete(null)}>やめる</Button>
                  </>
                ) : (
                  <Button onClick={() => setPendingDelete(asset.id)}>削除</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        <Card title="種類別（負債を除く）">
          <Breakdown rows={figure.byCategory.map((group) => ({ label: CATEGORY_LABEL[group.key], amount: group.amount }))} />
        </Card>
        <Card title="口座制度別（負債を除く）">
          <Breakdown rows={figure.byAccount.map((group) => ({ label: ACCOUNT_LABEL[group.key], amount: group.amount }))} />
        </Card>
      </div>
    </div>
  )
}

function Breakdown({ rows }: { rows: { label: string; amount: number }[] }) {
  if (rows.length === 0) return <p className="text-sm muted">資産がありません。</p>
  return (
    <ul className="grid gap-1 text-sm">
      {rows.map((row) => (
        <li key={row.label} className="flex justify-between gap-3">
          <span>{row.label}</span>
          <Money value={row.amount} />
        </li>
      ))}
    </ul>
  )
}

function AssetEditor({
  form,
  setForm,
  onClose,
  onNotice,
}: {
  form: AssetForm
  setForm: (form: AssetForm) => void
  onClose: () => void
  onNotice: (message: string) => void
}) {
  const store = useStore()
  const set = (patch: Partial<AssetForm>) => setForm({ ...form, ...patch })
  const save = () => {
    const balance = parseYen(form.balance)
    const acquisitionCost = parseYen(form.acquisitionCost)
    const marketValue = parseYen(form.marketValue)
    if (balance == null || acquisitionCost == null || marketValue == null) {
      onNotice('金額は0以上の整数にしてください')
      return
    }
    const asset: Asset = {
      id: form.id,
      name: form.name,
      category: form.category,
      accountSystem: form.accountSystem,
      scope: 'personal',
      institution: form.institution,
      balance,
      acquisitionCost,
      marketValue,
      liquidity: form.liquidity,
      withdrawalNote: form.withdrawalNote,
      updatedOn: form.updatedOn,
    }
    const error = store.saveAsset(asset, form.mode)
    onNotice(error ?? (form.mode === 'create' ? '資産を追加しました' : '資産を保存しました'))
    if (!error) onClose()
  }
  return (
    <Card title={form.mode === 'create' ? '資産の追加' : '資産の編集'}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="名前"><input className="field" value={form.name} onChange={(event) => set({ name: event.target.value })} /></Field>
        <Field label="金融機関"><input className="field" value={form.institution} onChange={(event) => set({ institution: event.target.value })} /></Field>
        <Field label="種類">
          <select className="select" value={form.category} onChange={(event) => set({ category: event.target.value as AssetCategory })}>
            {ASSET_CATEGORIES.map((category) => <option key={category} value={category}>{CATEGORY_LABEL[category]}</option>)}
          </select>
        </Field>
        <Field label="口座制度">
          <select className="select" value={form.accountSystem} onChange={(event) => set({ accountSystem: event.target.value as AccountSystem })}>
            {ACCOUNT_SYSTEMS.map((account) => <option key={account} value={account}>{ACCOUNT_LABEL[account]}</option>)}
          </select>
        </Field>
        <Field label="流動性">
          <select className="select" value={form.liquidity} onChange={(event) => set({ liquidity: event.target.value as Liquidity })}>
            {LIQUIDITIES.map((liquidity) => <option key={liquidity} value={liquidity}>{LIQUIDITY_LABEL[liquidity]}</option>)}
          </select>
        </Field>
        <Field label="更新日"><input className="field" type="date" value={form.updatedOn} onChange={(event) => set({ updatedOn: event.target.value })} /></Field>
        <Field label={form.category === 'liability' ? '残高（借入残高）' : '残高'}>
          <input className="field" inputMode="numeric" value={form.balance} onChange={(event) => set({ balance: event.target.value })} />
        </Field>
        <Field label="取得額"><input className="field" inputMode="numeric" value={form.acquisitionCost} onChange={(event) => set({ acquisitionCost: event.target.value })} /></Field>
        <Field label="評価額"><input className="field" inputMode="numeric" value={form.marketValue} onChange={(event) => set({ marketValue: event.target.value })} /></Field>
        <Field label="引き出し制限のメモ"><input className="field" value={form.withdrawalNote} onChange={(event) => set({ withdrawalNote: event.target.value })} /></Field>
      </div>
      {form.category === 'liability' ? <p className="mt-3 text-sm muted">負債は正の数で記録し、純資産では差し引きます。</p> : null}
      <p className="mt-3 text-sm muted">個人と世帯の切替は Phase 3 です。いまは個人として保存します。</p>
      <div className="mt-3 flex gap-2">
        <Button tone="primary" onClick={save}>保存</Button>
        <Button onClick={onClose}>閉じる</Button>
      </div>
    </Card>
  )
}

function toForm(asset: Asset): AssetForm {
  return {
    id: asset.id,
    name: asset.name,
    category: asset.category,
    accountSystem: asset.accountSystem,
    institution: asset.institution,
    balance: String(asset.balance),
    acquisitionCost: String(asset.acquisitionCost),
    marketValue: String(asset.marketValue),
    liquidity: asset.liquidity,
    withdrawalNote: asset.withdrawalNote,
    updatedOn: asset.updatedOn,
    mode: 'edit',
  }
}

function BulkEditor({ onNotice, onClose }: { onNotice: (message: string) => void; onClose: () => void }) {
  const store = useStore()
  const data = store.data
  const [updatedOn, setUpdatedOn] = useState(todayIso())
  const [rows, setRows] = useState<Record<string, { marketValue: string; balance: string }>>(() =>
    Object.fromEntries((data?.assets ?? []).map((asset) => [asset.id, { marketValue: String(asset.marketValue), balance: String(asset.balance) }])),
  )
  if (!data) return null
  const save = () => {
    const parsed = []
    for (const asset of data.assets) {
      const row = rows[asset.id]
      const marketValue = parseYen(row?.marketValue ?? '')
      const balance = parseYen(row?.balance ?? '')
      if (marketValue == null || balance == null) {
        onNotice('金額は0以上の整数にしてください')
        return
      }
      parsed.push({ id: asset.id, marketValue, balance })
    }
    const error = store.bulkUpdate(parsed, updatedOn)
    onNotice(error ?? '評価額を一括更新しました')
    if (!error) onClose()
  }
  return (
    <Card title="評価額の一括更新">
      <Field label="更新日">
        <input className="field max-w-xs" type="date" value={updatedOn} onChange={(event) => setUpdatedOn(event.target.value)} />
      </Field>
      <ul className="mt-3 grid gap-3">
        {data.assets.map((asset) => (
          <li key={asset.id} className="grid gap-2 md:grid-cols-[1fr_10rem_10rem] md:items-end">
            <p className="text-sm">{asset.name}</p>
            <Field label="評価額">
              <input className="field" inputMode="numeric" value={rows[asset.id]?.marketValue ?? ''} onChange={(event) => setRows({ ...rows, [asset.id]: { marketValue: event.target.value, balance: rows[asset.id]?.balance ?? '' } })} />
            </Field>
            <Field label="残高">
              <input className="field" inputMode="numeric" value={rows[asset.id]?.balance ?? ''} onChange={(event) => setRows({ ...rows, [asset.id]: { marketValue: rows[asset.id]?.marketValue ?? '', balance: event.target.value } })} />
            </Field>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <Button tone="primary" onClick={save}>保存</Button>
        <Button onClick={onClose}>閉じる</Button>
      </div>
    </Card>
  )
}
