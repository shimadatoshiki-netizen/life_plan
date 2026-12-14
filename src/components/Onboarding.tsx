import { useEffect, useRef, useState } from 'react'
import { formatSignedYen, formatYen } from '../domain/money.ts'
import { todayIso } from '../domain/months.ts'
import { emptyDraft, INTERESTS, ONBOARDING_DRAFT_KEY, onboardingSummary, parseDraft, parseOnboardingFields,
  type Interest, type MoneyField, type OnboardingDraft } from '../domain/onboarding.ts'
import { useStore } from '../state/store.tsx'
import { BackupControls } from './BackupControls.tsx'
import { Button, Field, Notice } from './ui.tsx'

const TITLES = ['自分の人生を、自分で設計する。', 'まずは、今の自分を知る。', 'これから、何を考えたい？', 'あなたの人生の、新しいページ。']
const AXES = [
  { id: 'money', label: 'お金', color: '#92A68F' },
  { id: 'time', label: '時間', color: '#AEBFCC' },
  { id: 'values', label: '価値観', color: '#B8AEC8' },
  { id: 'experience', label: '経験', color: '#D9C19A' },
] as const
const ASSET_FIELDS: [MoneyField, string][] = [['cash', '預金・現金'], ['invested', '株式・投資信託などの投資資産'], ['debt', '借入・ローン残高']]
const FLOW_FIELDS: [MoneyField, string][] = [['income', '毎月の手取り収入'], ['living', '毎月の生活費（投資積立を除く）'], ['investment', '毎月の投資積立']]

function readDraft(session: string | null) {
  try {
    return parseDraft(localStorage.getItem(ONBOARDING_DRAFT_KEY), session)
  } catch {
    return emptyDraft(session)
  }
}

export function InterestPicker({ value, onChange }: { value: Interest[]; onChange: (next: Interest[]) => void }) {
  return <fieldset className="grid gap-2 sm:grid-cols-2">
    <legend className="sr-only">関心テーマ</legend>
    {INTERESTS.map(({ id, label }) => (
      <label key={id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--line)] px-3 py-3 text-sm has-checked:bg-[color-mix(in_srgb,var(--accent)_8%,var(--panel))]">
        <input type="checkbox" checked={value.includes(id)}
          onChange={(event) => onChange(event.currentTarget.checked ? [...value, id] : value.filter((selected) => selected !== id))} />
        {label}
      </label>
    ))}
  </fieldset>
}

export function Onboarding({ session }: { session: string | null }) {
  const store = useStore()
  const [draft, setDraft] = useState(() => readDraft(session))
  const [importOpen, setImportOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [draftWarning, setDraftWarning] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const { step, fields, interests } = draft
  const parsed = parseOnboardingFields(fields)
  const summary = 'error' in parsed ? null : onboardingSummary(parsed)
  const hasEntries = Object.values(fields).some((value) => value.trim())

  useEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [step])

  const update = (next: OnboardingDraft) => {
    setDraft(next)
    setMessage('')
    try {
      localStorage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify(next))
      setDraftWarning('')
    } catch {
      setDraftWarning('途中の入力をこのブラウザに保存できませんでした。この画面を開いたまま続けられます。')
    }
  }
  const move = (next: OnboardingDraft['step']) => {
    if (step === 1 && next === 2 && 'error' in parsed) {
      setMessage(parsed.error)
      document.getElementById(`start-${parsed.field}`)?.focus()
      return
    }
    update({ ...draft, step: next })
  }
  const openHome = () => {
    try { localStorage.removeItem(ONBOARDING_DRAFT_KEY) } catch { /* Saved data takes precedence on the next launch. */ }
    window.location.replace('#/home')
    window.scrollTo(0, 0)
  }
  const finish = () => {
    const error = store.finishOnboarding(draft)
    if (error) setMessage(error)
    else openHome()
  }
  const moneyFields = (items: [MoneyField, string][]) => items.map(([key, label]) => (
    <Field key={key} label={`${label}（万円）`}>
      <input className="field min-w-0" id={`start-${key}`} value={fields[key]} inputMode="decimal" maxLength={24}
        onChange={(event) => update({ ...draft, fields: { ...fields, [key]: event.currentTarget.value } })} />
    </Field>
  ))

  return (
    <main className={`start-screen ${step === 0 ? 'start-welcome' : ''}`}>
      <div className="start-brand">
        <span className="start-logo"><img src="/brand/logo-symbol.png" alt="" width="48" height="63" /></span>
        <div><p className="start-name">Prismapage</p><p className="text-xs muted">プリズマページ</p></div>
      </div>
      {step > 0 ? <ol className="start-steps" aria-label="初回設定のステップ">
        {['現在地', '関心', '確認'].map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined}>{label}</li>)}
      </ol> : null}
      <section className="start-panel" aria-labelledby="start-title">
        <h1 id="start-title" ref={heading} tabIndex={-1}>{TITLES[step]}</h1>
        {draftWarning ? <Notice>{draftWarning}</Notice> : null}
        {message ? <Notice>{message}</Notice> : null}
        {step === 0 ? <>
          <p className="start-description">お金・時間・生活のバランスを考える。</p>
          <ul className="start-axes">{AXES.map(({ id, label, color }) => <li key={id}>
            <span className={`start-axis-icon start-axis-${id}`} style={{ backgroundColor: color }} aria-hidden="true"><i /></span>
            {label}
          </li>)}</ul>
          <p className="start-tagline">今を知る。未来を描く。自分で選ぶ。</p>
          <p className="start-description">分かることから、少しずつ。すべて入力する必要はありません。</p>
          <div className="start-actions">
            <Button tone="primary" onClick={() => move(1)}>はじめる</Button>
            <button type="button" className="text-sm underline" aria-expanded={importOpen} onClick={() => setImportOpen(!importOpen)}>以前のデータを読み込む</button>
          </div>
          {importOpen ? <div className="rounded-xl border border-[var(--line)] p-3 text-left"><BackupControls onImported={openHome} /></div> : null}
        </> : null}
        {step === 1 ? <>
          <p className="start-description">おおよその金額で大丈夫です。分からない項目は空欄のまま進めます。</p>
          <form className="grid gap-4" noValidate onSubmit={(event) => { event.preventDefault(); move(2) }}>
            <div className="max-w-[14rem]"><Field label="年齢（任意）"><input className="field" id="start-age"
              inputMode="numeric" maxLength={3} value={fields.age}
              onChange={(event) => update({ ...draft, fields: { ...fields, age: event.currentTarget.value } })} /></Field></div>
            <fieldset className="start-fields"><legend>現在持っているお金</legend>{moneyFields(ASSET_FIELDS)}</fieldset>
            <fieldset className="start-fields"><legend>普段のお金の流れ</legend>{moneyFields(FLOW_FIELDS)}</fieldset>
            <p className="start-description">確認できている0円は「0」と入力します。住宅、口座別の内訳、詳しい負債は後から資産画面で登録できます。</p>
            <div className="start-actions">
              <Button tone="primary" type="submit">次へ</Button>
              <Button disabled={hasEntries} onClick={() => move(2)}>入力せずに進む</Button>
              <Button onClick={() => move(0)}>戻る</Button>
            </div>
          </form>
        </> : null}
        {step === 2 ? <>
          <p className="start-description">今、少しでも気になっていることを選んでみましょう。後から変更できます。</p>
          <InterestPicker value={interests} onChange={(next) => update({ ...draft, interests: next })} />
          <div className="start-actions">
            <Button tone="primary" onClick={() => move(3)}>次へ</Button>
            <Button disabled={interests.length > 0} onClick={() => move(3)}>まだ決まっていない</Button>
            <Button onClick={() => move(1)}>戻る</Button>
          </div>
        </> : null}
        {step === 3 ? <>
          <p className="start-description">今分かっていることから始めましょう。</p>
          <dl className="start-summary">
            <div><dt>現在の金融資産の概算</dt><dd>{summary?.finance != null
              ? formatYen(summary.finance) : '未確認'}
              {summary?.finance == null && summary?.enteredAssets != null ? <small>入力済みのみ {formatYen(summary.enteredAssets)}</small> : null}</dd></div>
            <div><dt>入力範囲での資産と負債の差額</dt><dd>{summary?.difference != null ? formatSignedYen(summary.difference) : '未確認'}</dd></div>
            <div><dt>毎月の現金余剰</dt><dd>{summary?.remaining != null ? formatSignedYen(summary.remaining) : '未確認'}</dd></div>
            <div><dt>関心テーマ</dt><dd>{interests.length ? INTERESTS.filter(({ id }) => interests.includes(id)).map(({ label }) => label).join('、') : '未選択'}</dd></div>
          </dl>
          {summary?.enteredAssets != null || ('debt' in parsed && parsed.debt !== null) ?
            <p className="start-description">概算資産・負債の評価日は開始日（{todayIso()}）で記録します。</p> : null}
          <div className="start-actions">
            <Button tone="primary" onClick={finish}>自分のページを開く</Button>
            <Button onClick={() => move(1)}>入力内容を見直す</Button>
            <Button onClick={() => move(2)}>戻る</Button>
          </div>
        </> : null}
      </section>
      <footer className="start-footer">
        <p>入力した情報は、このブラウザ内に保存されます。</p>
        <details><summary className="cursor-pointer underline">バックアップについて</summary>
          <p className="mt-2">ブラウザのデータを削除すると記録が失われることがあります。利用開始後は設定からJSONを書き出して保管できます。</p>
        </details>
      </footer>
    </main>
  )
}
