import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { applyYenKey, formatYen, parseYen } from '../domain/money.ts'
import { Field } from './ui.tsx'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'backspace'] as const

export function YenPad({
  title,
  initial,
  onCommit,
  onClose,
}: {
  title: string
  initial: string
  onCommit: (value: number) => void
  onClose: () => void
}) {
  const [digits, setDigits] = useState(initial)
  const digitsRef = useRef(digits)
  const onCommitRef = useRef(onCommit)
  const onCloseRef = useRef(onClose)
  digitsRef.current = digits
  onCommitRef.current = onCommit
  onCloseRef.current = onClose

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        const value = parseYen(digitsRef.current)
        if (value != null) onCommitRef.current(value)
        return
      }
      if (event.key === 'Backspace') {
        event.preventDefault()
        setDigits((current) => applyYenKey(current, 'backspace'))
        return
      }
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault()
        setDigits((current) => applyYenKey(current, event.key))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const commit = () => {
    const value = parseYen(digits)
    if (value != null) onCommit(value)
  }

  return createPortal(
    <div
      className="pad-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }}
    >
      <div
        className="pad"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <p className="text-sm muted">{title}</p>
        <p className="num mt-1 text-4xl font-semibold">{formatYen(Number(digits))}</p>
        <div className="pad-keys mt-4">
          {KEYS.map((key) => (
            <button key={key} type="button" className="pad-key" onClick={() => setDigits((current) => applyYenKey(current, key))}>
              {key === 'backspace' ? '⌫' : key}
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" className="pad-key" onClick={() => setDigits('0')}>クリア</button>
          <button type="button" className="pad-key pad-ok" onClick={commit}>決定</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function AmountButton({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const parsed = parseYen(value)
  return (
    <Field label={label}>
      <button type="button" className="field num text-left" onClick={() => setOpen(true)} aria-label={`${label}を電卓で入力`}>
        {parsed == null ? 'タップして入力' : formatYen(parsed)}
      </button>
      {open ? (
        <YenPad
          title={label}
          initial={parsed == null ? '0' : String(parsed)}
          onClose={() => setOpen(false)}
          onCommit={(next) => {
            onChange(String(next))
            setOpen(false)
          }}
        />
      ) : null}
    </Field>
  )
}
