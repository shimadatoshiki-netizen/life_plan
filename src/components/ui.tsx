import { useEffect, useRef, type InputHTMLAttributes, type ReactNode } from 'react'
import { formatSignedYen, formatYen } from '../domain/money.ts'

export function Card({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-4 ${className}`}>
      {title ? <h2 className="mb-3 text-sm font-semibold">{title}</h2> : null}
      {children}
    </section>
  )
}

export function Button({
  children,
  onClick,
  type = 'button',
  tone = 'default',
  disabled = false,
  pressed,
}: {
  children: ReactNode
  onClick?: () => void
  type?: 'button' | 'submit'
  tone?: 'default' | 'primary'
  disabled?: boolean
  pressed?: boolean
}) {
  return (
    <button type={type} className={`btn ${tone === 'primary' ? 'btn-primary' : ''}`} onClick={onClick} disabled={disabled} aria-pressed={pressed}>
      {children}
    </button>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="muted">{label}</span>
      {children}
    </label>
  )
}

export function TextInput({
  value,
  onChange,
  className = 'field',
  ...rest
}: {
  value: string
  onChange: (next: string) => void
  className?: string
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'className'>) {
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const input = ref.current
    if (!input || document.activeElement === input) return
    if (input.value !== value) input.value = value
  }, [value])

  return (
    <input
      {...rest}
      ref={ref}
      className={className}
      type="text"
      lang="ja"
      inputMode="text"
      autoCapitalize="off"
      autoCorrect="on"
      enterKeyHint="done"
      defaultValue={value}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  )
}

export function Notice({ children }: { children: string }) {
  return (
    <p className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm" role="status">
      {children}
    </p>
  )
}

export function Money({ value, signed = false }: { value: number; signed?: boolean }) {
  const text = signed ? formatSignedYen(value) : formatYen(value)
  const tone = signed && value > 0 ? 'good' : signed && value < 0 ? 'bad' : ''
  return <span className={`num ${tone}`}>{text}</span>
}

export function downloadText(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
