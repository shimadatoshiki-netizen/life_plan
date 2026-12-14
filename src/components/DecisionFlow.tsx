import { useEffect, useRef, useState } from 'react'
import { AXES, AXIS_LABEL, createDecision, type DecisionComparison, type DecisionRecord } from '../domain/decision.ts'
import { decisionPreviewPath } from '../domain/decisionImpact.ts'
import type { DecisionField, DecisionTheme } from '../domain/decisionThemes.ts'
import { useStore } from '../state/store.tsx'
import { Button, Card, Field, Notice } from './ui.tsx'

const STEPS = ['現在地', '気づき', '比較と判断'] as const

export function DecisionFlow({ theme, previous, initialTopic }: { theme: DecisionTheme; previous?: DecisionRecord; initialTopic?: string }) {
  const store = useStore()
  const [step, setStep] = useState(0)
  const [inputs, setInputs] = useState<Record<string, string>>(previous?.comparison.inputs ?? (initialTopic ? { topic: initialTopic } : {}))
  const [staged, setStaged] = useState(previous?.comparison.inputs.staged === 'yes')
  const [selected, setSelected] = useState(previous?.selectedId ?? '')
  const [reason, setReason] = useState(previous?.reason ?? '')
  const [reviewWhen, setReviewWhen] = useState(previous?.reviewWhen ?? '')
  const [saved, setSaved] = useState<DecisionRecord | null>(null)
  const [notice, setNotice] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const template = store.data?.templates.find((candidate) => candidate.kind === 'normal')
  const templateInputs = theme.templateInputs
  const suggestion = theme.suggestion
  const comparison = theme.compare(inputs, staged)
  const selectedOption = comparison.options.find(({ id }) => id === selected)
  useEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [])

  const update = (id: string, value: string) => {
    const fromTemplate = theme.templateFields?.includes(id)
    setInputs((current) => ({ ...current, [id]: value, ...(fromTemplate ? { source: '' } : {}) }))
  }
  const move = (next: number) => {
    const error = step === 0 && next > 0 ? theme.validate(inputs) : null
    setNotice(error ?? '')
    if (error) return
    setStep(next)
    heading.current?.focus()
  }
  const record = (selectedId: string | null) => {
    const validation = theme.validate(inputs, true)
    if (validation) {
      setNotice(validation)
      return
    }
    const entry = createDecision(comparison, { selectedId, reason, reviewWhen, previousId: previous?.id ?? null })
    const error = store.saveDecision(entry)
    setNotice(error ?? '')
    if (!error) setSaved(entry)
  }
  const note = (id: string, label: string) => (
    <Field label={label}>
      <textarea className="field" rows={2} value={inputs[id] ?? ''} onChange={(event) => update(id, event.currentTarget.value)} />
    </Field>
  )
  const field = ({ id, label, kind }: DecisionField) => kind ? (
    <Field key={id} label={label}>
      <input className="field" inputMode={kind === 'number' ? 'numeric' : 'text'} value={inputs[id] ?? ''} onChange={(event) => update(id, event.currentTarget.value)} />
    </Field>
  ) : <div key={id}>{note(id, label)}</div>

  if (saved) return (
    <Card title={saved.selectedId === null ? '保留として保存しました' : '選んだ案を保存しました'}>
      <p className="text-sm">判断した時点の条件と比較は、履歴から読み返せます。</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a className="btn" href="#/history">判断の履歴へ</a>
        <DecisionPreviewLink decision={saved} />
      </div>
    </Card>
  )

  return (
    <div className="grid gap-3">
      <div>
        <a href="#/home" className="text-sm muted underline">ホームへ</a>
        <h2 ref={heading} tabIndex={-1} className="mt-2 text-2xl font-semibold">{theme.title}</h2>
        {previous ? <p className="text-sm muted">保存時の条件を使って再検討します。今回の判断は別の記録に残ります。</p> : null}
        <ol className="mt-3 flex flex-wrap gap-2 text-sm" aria-label="検討の進み具合">
          {STEPS.map((label, index) => (
            <li key={label} aria-current={index === step ? 'step' : undefined} className={index === step ? 'font-semibold' : 'muted'}>
              {index + 1}. {label}
            </li>
          ))}
        </ol>
      </div>
      {notice && step !== 2 ? <Notice>{notice}</Notice> : null}
      {step === 0 ? (
        <Card title="希望と、今の条件">
          <div className="grid gap-3">
            {theme.topic ? <Field label={theme.topic}><input className="field" value={inputs.topic ?? ''} onChange={(event) => update('topic', event.target.value)} /></Field> : null}
            {note('hope', theme.hope)}
            {note('premise', theme.premise)}
            {theme.numbers.length ? <details>
              <summary className="cursor-pointer font-medium">数字でも比べる（任意）</summary>
              <p className="my-2 text-sm muted">分からない項目は空欄で進めます。0円が分かっている場合は0と入力できます。</p>
              {template && templateInputs ? (
                <Button onClick={() => setInputs((current) => ({
                  ...current, ...templateInputs(template), source: `通常月「${template.name}」`,
                }))}>通常月の収支を使う</Button>
              ) : null}
              {inputs.source ? <p className="mt-2 text-sm muted">{inputs.source}を参照中</p> : null}
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {theme.numbers.map(({ id, label }) => (
                  <Field label={label} key={id}>
                    <input className="field" inputMode="numeric" value={inputs[id] ?? ''} onChange={(event) => update(id, event.currentTarget.value)} />
                  </Field>
                ))}
              </div>
            </details> : null}
          </div>
        </Card>
      ) : null}
      {step === 1 ? (
        <Card title="変わりそうな前提">
          <div className="grid gap-4">
            {theme.questions.map(({ id, question, reason: explanation }) => (
              <div className="grid gap-1" key={id}>
                {note(id, question)}
                <p className="text-sm muted">{explanation}</p>
              </div>
            ))}
            {suggestion ? <label className="flex items-start gap-2 border-t border-[var(--line)] pt-3 text-sm">
              <input type="checkbox" className="mt-1" checked={staged} onChange={(event) => {
                setStaged(event.currentTarget.checked)
                if (!event.currentTarget.checked && selected === suggestion.optionId) setSelected('')
              }} />
              <span><strong>{suggestion.title}</strong><br />{suggestion.reason}</span>
            </label> : null}
          </div>
        </Card>
      ) : null}
      {step === 2 ? (
        <>
          {theme.optionNotes ? <Card title="案ごとに見ておきたいこと">
            <div className="grid gap-3 sm:grid-cols-2">
              {theme.optionNotes.map(field)}
            </div>
          </Card> : null}
          {theme.optionGroups ? <Card title="案ごとの条件をメモする">
            <p className="mb-2 text-sm muted">どの項目も任意です。金額や時間が分からない場合は、分かっている前提だけで比べられます。</p>
            {theme.optionGroups.filter(({ id }) => id !== suggestion?.optionId || staged).map((group) => (
              <details key={group.id} className="border-t border-[var(--line)] py-2">
                <summary className="cursor-pointer py-1 font-medium">{group.title}</summary>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">{group.fields.map(field)}</div>
              </details>
            ))}
          </Card> : null}
          <Card title="4つの視点で比較">
            <ComparisonView comparison={comparison} />
          </Card>
          <Card title="今の判断を残す">
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">どの案を選びますか？</legend>
              {comparison.options.map((option) => (
                <label key={option.id} className="flex items-center gap-2 rounded-lg border border-[var(--line)] px-3 py-2">
                  <input type="radio" name="decision-option" value={option.id} checked={selected === option.id} onChange={() => setSelected(option.id)} />
                  {option.title}
                </label>
              ))}
            </fieldset>
            <div className="my-3 grid gap-3 sm:grid-cols-2">
              <Field label="判断理由（任意）"><textarea rows={2} className="field" value={reason} onChange={(event) => setReason(event.currentTarget.value)} /></Field>
              <Field label="見直すきっかけ（任意）"><textarea rows={2} className="field" value={reviewWhen} onChange={(event) => setReviewWhen(event.currentTarget.value)} /></Field>
            </div>
            {notice ? <div className="mb-3"><Notice>{notice}</Notice></div> : null}
            <div className="flex flex-wrap gap-2">
              <Button tone="primary" disabled={!selectedOption} onClick={() => record(selectedOption?.id ?? null)}>選んだ案を保存</Button>
              <Button onClick={() => record(null)}>保留として保存</Button>
            </div>
          </Card>
        </>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {step > 0 ? <Button onClick={() => move(step - 1)}>戻る</Button> : null}
        {step < 2 ? <Button tone="primary" onClick={() => move(step + 1)}>{step === 0 ? '気づきへ' : '比較へ'}</Button> : null}
      </div>
    </div>
  )
}

export function DecisionPreviewLink({ decision }: { decision: DecisionRecord }) {
  const path = decisionPreviewPath(decision)
  return path ? <a className="btn" href={path}>将来への影響を見る</a> : null
}

export function ComparisonView({ comparison }: { comparison: DecisionComparison }) {
  return (
    <div className="grid gap-3">
      {comparison.hope ? <p className="text-sm whitespace-pre-wrap break-words">希望　{comparison.hope}</p> : null}
      {comparison.premise ? <p className="text-sm whitespace-pre-wrap break-words">守りたい条件　{comparison.premise}</p> : null}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {comparison.options.map((option) => (
          <section key={option.id} className="min-w-0 rounded-xl border border-[var(--line)] p-3">
            <h4 className="font-semibold">{option.title}</h4>
            <dl className="mt-2 grid gap-2 text-sm">
              {AXES.map((axis) => (
                <div key={axis}>
                  <dt className="font-medium muted">{AXIS_LABEL[axis]}</dt>
                  <dd className="whitespace-pre-wrap break-words">{option.axes[axis]}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer">比較に使った前提・気づき</summary>
        <dl className="mt-2 grid gap-2 break-words">
          {comparison.conditions.map(({ label, value }) => <div key={label}><dt className="muted">{label}</dt><dd>{value}</dd></div>)}
          {comparison.insights.map(({ question, answer }) => <div key={question}><dt className="muted">{question}</dt><dd className="whitespace-pre-wrap">{answer || '未確認'}</dd></div>)}
        </dl>
      </details>
    </div>
  )
}
