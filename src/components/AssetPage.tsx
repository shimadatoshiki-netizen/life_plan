import { useEffect, useState } from 'react'
import { totals } from '../domain/aggregate.ts'
import { applyAccount, applyCategory, assetFormProfile, institutionGroups, OTHER_INSTITUTION, savedInstitutions } from '../domain/assetForm.ts'
import { createId } from '../domain/ids.ts'
import { ACCOUNT_LABEL, ASSET_CATEGORIES, CATEGORY_LABEL, LIQUIDITIES, LIQUIDITY_LABEL } from '../domain/labels.ts'
import { parseYen } from '../domain/money.ts'
import { startingAssetType } from '../domain/startingPoint.ts'
import { todayIso } from '../domain/months.ts'
import type { AccountSystem, Asset, AssetCategory, Liquidity } from '../domain/types.ts'
import { useStore } from '../state/store.tsx'
import { AllocationPie } from './Charts.tsx'
import { AmountButton } from './YenPad.tsx'
import { Button, Card, Field, Money, Notice, TextInput } from './ui.tsx'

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
  useEffect(() => {
    if (!form) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('.pad')) setForm(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [form])
  if (!data) return null
  const figure = totals(data.assets)
  const startingAssets = data.assets.filter((asset) => asset.marketValue > 0 && startingAssetType(asset) !== undefined)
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
    <div className="grid gap-3 pb-20">
      {ordered.length ? <>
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
      </> : null}
      {notice ? <Notice>{notice}</Notice> : null}
      {startingAssets.length ? <Card title="概算を明細に分ける">
        {startingAssets.map((asset) => (
        <details key={asset.id} className="mt-2 text-sm">
          <summary className="cursor-pointer">{asset.name} の残り　<Money value={asset.marketValue} /></summary>
          <p className="my-2 muted">振り分けた額を概算枠から差し引き、資産や負債の合計を保ちます。</p>
          <form className="grid gap-2 sm:grid-cols-2" onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            const fields = new FormData(form)
            const amount = parseYen(String(fields.get('amount') ?? ''))
            const error = amount === null ? '金額を確認してください。' : store.splitStartingAsset(asset.id, String(fields.get('name') ?? ''), amount)
            setNotice(error ?? '概算枠から明細へ振り分けました。')
            if (!error) form.reset()
          }}>
            <Field label="明細の名前"><input className="field" name="name" required /></Field>
            <Field label="振り分ける金額（円）"><input className="field" type="number" name="amount" min={1} max={asset.marketValue} step={1} required /></Field>
            <div><Button type="submit">概算枠から振り分ける</Button></div>
          </form>
        </details>))}
      </Card> : null}
      {ordered.length ? <div className="flex flex-wrap gap-2">
        <Button onClick={() => { setForm(null); setBulk((value) => !value) }}>{bulk ? '一覧に戻る' : '評価額を一括更新'}</Button>
      </div> : null}
      {form ? (
        <>
          <button type="button" className="add-backdrop" aria-label="閉じる" onClick={() => setForm(null)} />
          <section className="add-sheet card p-4" role="dialog" aria-label={form.mode === 'create' ? '資産の追加' : '資産の編集'}>
            <AssetEditor form={form} setForm={setForm} onClose={() => setForm(null)} onNotice={setNotice} />
          </section>
        </>
      ) : null}
      <button
        type="button"
        className="add-fab"
        aria-label={form ? '閉じる' : '資産を追加'}
        onClick={() => (form ? setForm(null) : openCreate())}
      >
        {form ? '×' : '+'}
      </button>
      {bulk ? <BulkEditor onNotice={setNotice} onClose={() => setBulk(false)} /> : null}
      <Card title="資産と負債">
        {ordered.length === 0 ? <div className="grid gap-2">
          <p className="text-sm muted">現金や預金など、把握している資産から入力できます。</p>
          <div><Button tone="primary" onClick={openCreate}>最初の資産を追加</Button></div>
        </div> : null}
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
                <Button onClick={() => {
                  setForm(null)
                  setBulk(false)
                  setPendingDelete(null)
                  setNotice(store.duplicateAsset(asset.id) ?? `「${asset.name}」をコピーしました`)
                }}>コピー</Button>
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
          <AllocationPie
            total={figure.assets}
            rows={figure.byCategory.map((group) => ({ label: CATEGORY_LABEL[group.key], amount: group.amount }))}
          />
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
  const [otherInstitution, setOtherInstitution] = useState(false)
  const profile = assetFormProfile(form.category)
  const groups = profile.institution
    ? institutionGroups(profile.institution, savedInstitutions(store.data?.assets ?? [], profile.institution))
    : []
  const institutionNames = groups.flatMap((group) => group.names)
  const showOther = otherInstitution || (form.institution !== '' && form.institution !== '手元' && !institutionNames.includes(form.institution))
  const set = (patch: Partial<AssetForm>) => setForm({ ...form, ...patch })
  const save = () => {
    const balance = profile.amount === 'balance' ? parseYen(form.balance) : parseYen(form.marketValue)
    const acquisitionCost = profile.amount === 'balance' ? balance : parseYen(form.acquisitionCost)
    const marketValue = profile.amount === 'balance' ? balance : parseYen(form.marketValue)
    if (balance == null || acquisitionCost == null || marketValue == null) {
      onNotice('金額は0以上の整数にしてください')
      return
    }
    const asset: Asset = {
      id: form.id,
      name: form.name,
      category: form.category,
      accountSystem: profile.accounts ? form.accountSystem : profile.accountDefault,
      scope: 'personal',
      institution: profile.institution ? form.institution : form.category === 'cash' ? '手元' : '',
      balance,
      acquisitionCost,
      marketValue,
      liquidity: profile.liquidityFixed ?? form.liquidity,
      withdrawalNote: profile.note ? form.withdrawalNote : '',
      updatedOn: form.updatedOn,
    }
    const error = store.saveAsset(asset, form.mode)
    onNotice(error ?? (form.mode === 'create' ? '資産を追加しました' : '資産を保存しました'))
    if (!error) onClose()
  }
  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold">{form.mode === 'create' ? '資産の追加' : '資産の編集'}</h2>
      <div className="grid gap-3">
        <Field label="種類">
          <select className="select" value={form.category} onChange={(event) => {
            setOtherInstitution(false)
            setForm(applyCategory(form, event.target.value as AssetCategory))
          }}>
            {ASSET_CATEGORIES.map((category) => <option key={category} value={category}>{CATEGORY_LABEL[category]}</option>)}
          </select>
        </Field>
        <Field label="名前"><TextInput value={form.name} onChange={(name) => set({ name })} /></Field>
        {profile.section ? (
          <div className="grid gap-3 rounded-xl border border-[var(--line)] p-3">
            <p className="text-sm font-medium">{profile.section}</p>
            <Field label={profile.institutionLabel}>
              <select
                className="select"
                value={showOther ? OTHER_INSTITUTION : form.institution}
                onChange={(event) => {
                  const value = event.target.value
                  if (value === OTHER_INSTITUTION) {
                    setOtherInstitution(true)
                    if (institutionNames.includes(form.institution)) set({ institution: '' })
                    return
                  }
                  setOtherInstitution(false)
                  set({ institution: value })
                }}
              >
                <option value="">選んでください</option>
                {groups.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.names.map((name) => <option key={name} value={name}>{name}</option>)}
                  </optgroup>
                ))}
                <option value={OTHER_INSTITUTION}>その他（手入力）</option>
              </select>
            </Field>
            {showOther ? (
              <Field label="金融機関名">
                <TextInput value={form.institution} onChange={(institution) => set({ institution })} />
              </Field>
            ) : null}
            {profile.accounts ? (
              <Field label="口座制度">
                <select className="select" value={form.accountSystem} onChange={(event) => setForm(applyAccount(form, event.target.value as AccountSystem))}>
                  {profile.accounts.map((account) => <option key={account} value={account}>{ACCOUNT_LABEL[account]}</option>)}
                </select>
              </Field>
            ) : null}
          </div>
        ) : null}
        {profile.liquidityFixed ? null : (
          <Field label="流動性">
            <select className="select" value={form.liquidity} onChange={(event) => set({ liquidity: event.target.value as Liquidity })}>
              {LIQUIDITIES.map((liquidity) => <option key={liquidity} value={liquidity}>{LIQUIDITY_LABEL[liquidity]}</option>)}
            </select>
          </Field>
        )}
        <Field label="更新日"><input className="field" type="date" value={form.updatedOn} onChange={(event) => set({ updatedOn: event.target.value })} /></Field>
        {profile.amount === 'balance' ? (
          <AmountButton label={form.category === 'liability' ? '残高（借入残高）' : '残高'} value={form.balance} onChange={(balance) => set({ balance })} />
        ) : (
          <>
            <AmountButton label="取得額" value={form.acquisitionCost} onChange={(acquisitionCost) => set({ acquisitionCost })} />
            <div>
              <Button onClick={() => {
                const amount = parseYen(form.acquisitionCost)
                if (amount == null) {
                  onNotice('取得額を入れてから評価額に写してください')
                  return
                }
                set({ marketValue: String(amount) })
              }}>取得額を評価額にする</Button>
            </div>
            <AmountButton label="評価額" value={form.marketValue} onChange={(marketValue) => set({ marketValue })} />
          </>
        )}
        {profile.note ? <Field label="引き出し制限のメモ"><TextInput value={form.withdrawalNote} onChange={(withdrawalNote) => set({ withdrawalNote })} /></Field> : null}
      </div>
      {form.category === 'liability' ? <p className="mt-3 text-sm muted">負債は正の数で記録し、純資産では差し引きます。</p> : null}
      <p className="mt-3 text-sm muted">保存は個人です。世帯としての記録はまだありません。</p>
      <div className="mt-3 flex gap-2">
        <Button tone="primary" onClick={save}>保存</Button>
        <Button onClick={onClose}>閉じる</Button>
      </div>
    </div>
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
          <li key={asset.id} className="grid gap-2 border-b border-[var(--line)] pb-3">
            <p className="font-medium">{asset.name}</p>
            <AmountButton label="評価額" value={rows[asset.id]?.marketValue ?? ''} onChange={(marketValue) => setRows({ ...rows, [asset.id]: { marketValue, balance: rows[asset.id]?.balance ?? '' } })} />
            <AmountButton label="残高" value={rows[asset.id]?.balance ?? ''} onChange={(balance) => setRows({ ...rows, [asset.id]: { marketValue: rows[asset.id]?.marketValue ?? '', balance } })} />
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
