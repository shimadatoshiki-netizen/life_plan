import { describe, expect, it } from 'vitest'
import { applyYenKey, formatMonths, formatSignedYen, parseYen } from './money.ts'

describe('円の解釈', () => {
  it('桁区切りと全角数字を整数円にする', () => {
    expect(parseYen('320,000')).toBe(320_000)
    expect(parseYen('３２００００円')).toBe(320_000)
    expect(parseYen('0')).toBe(0)
  })

  it('小数、負数、空欄は受け取らない', () => {
    expect(parseYen('1.5')).toBeNull()
    expect(parseYen('-1')).toBeNull()
    expect(parseYen('')).toBeNull()
    expect(parseYen('1e5')).toBeNull()
  })

  it('電卓のキーで00と桁を足す', () => {
    expect(applyYenKey('0', '3')).toBe('3')
    expect(applyYenKey('3', '2')).toBe('32')
    expect(applyYenKey('32', '00')).toBe('3200')
    expect(applyYenKey('0', '00')).toBe('0')
    expect(applyYenKey('0', '0')).toBe('0')
    expect(applyYenKey('3200', 'backspace')).toBe('320')
    expect(applyYenKey('3', 'backspace')).toBe('0')
    expect(applyYenKey('15', 'clear')).toBe('0')
    expect(applyYenKey('999999999999', '0')).toBe('999999999999')
    expect(applyYenKey('999999999999', '00')).toBe('999999999999')
  })

  it('符号を文字でも示す', () => {
    expect(formatSignedYen(30_000)).toBe('+30,000円')
    expect(formatSignedYen(-50_000)).toBe('−50,000円')
    expect(formatMonths(1_600_000 / 190_000)).toBe('8.4か月')
    expect(formatMonths(null)).toBe('算出不可')
  })
})
