import { describe, expect, it } from 'vitest'
import { STARTER_HEADINGS, expenseHeadings, suggestHeading } from './heading.ts'

describe('費目', () => {
  it('名前からよく使う費目を選ぶ', () => {
    expect(suggestHeading('スマホ', [])).toBe('通信費')
    expect(suggestHeading('家賃', [])).toBe('住居費')
    expect(suggestHeading('スーパー', [])).toBe('食費')
    expect(suggestHeading('電気代', [])).toBe('光熱費')
    expect(suggestHeading('生命保険', [])).toBe('保険料')
    expect(suggestHeading('  ', [])).toBe('')
  })

  it('費目と同じ名前は1行のままにする', () => {
    expect(suggestHeading('食費', [])).toBe('')
    expect(suggestHeading('通信費', [])).toBe('')
  })

  it('同じ名前の最新の明細を優先する', () => {
    expect(suggestHeading('スマホ', [{ name: 'スマホ', group: '携帯代' }])).toBe('携帯代')
    expect(suggestHeading('スマホ', [{ name: 'スマホ', group: '通信費' }, { name: 'スマホ', group: '' }])).toBe('')
  })

  it('使った費目を決まった費目のあとに足す', () => {
    expect(expenseHeadings(['通信費', 'ペット', 'ペット'])).toEqual([...STARTER_HEADINGS, 'ペット'])
  })
})