const MAX_YEN_DIGITS = 12

export function applyYenKey(current: string, key: string): string {
  if (key === 'clear') return '0'
  if (key === 'backspace') {
    const next = current.slice(0, -1)
    return next === '' ? '0' : next
  }
  if (key !== '00' && !/^[0-9]$/.test(key)) return current
  if (current === '0') return key === '0' || key === '00' ? '0' : key
  const next = current + key
  if (next.length > MAX_YEN_DIGITS || !Number.isSafeInteger(Number(next))) return current
  return next
}

export function parseYen(input: string): number | null {
  const ascii = input.trim().replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
  const text = ascii.replace(/[円,\s，]/g, '')
  if (!/^\d+$/.test(text)) return null
  const value = Number(text)
  if (!Number.isSafeInteger(value)) return null
  return value
}

export function isYen(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function formatNumber(value: number): string {
  return Math.abs(Math.trunc(value)).toLocaleString('ja-JP')
}

export function formatYen(value: number): string {
  const sign = value < 0 ? '−' : ''
  return `${sign}${formatNumber(value)}円`
}

export function formatSignedYen(value: number): string {
  if (value > 0) return `+${formatNumber(value)}円`
  if (value < 0) return `−${formatNumber(value)}円`
  return '0円'
}

export function formatMan(value: number): string {
  const sign = value < 0 ? '−' : ''
  const abs = Math.abs(Math.trunc(value))
  if (abs < 10000) return `${sign}${formatNumber(abs)}円`
  const man = abs / 10000
  const digits = Number.isInteger(man) || man >= 100 ? 0 : 1
  const body = man.toLocaleString('ja-JP', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  })
  return `${sign}${body}万円`
}

export function formatPercentChange(delta: number, base: number): string | null {
  if (base === 0) return null
  const percent = (delta / base) * 100
  const rounded = Math.abs(percent).toFixed(1)
  if (percent > 0) return `+${rounded}%`
  if (percent < 0) return `−${rounded}%`
  return '0.0%'
}

export function formatMonths(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '算出不可'
  return `${value.toFixed(1)}か月`
}
