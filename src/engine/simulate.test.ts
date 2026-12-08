import { describe, expect, it } from 'vitest'
import { simulate } from './simulate.ts'

describe('シミュレーション', () => {
  it('Phase 1 では将来の金額を計算しない', () => {
    const result = simulate({
      asOfMonth: '2026-12',
      assets: [],
      items: [],
      parts: [],
      assumptions: { expectedReturnBps: 300, inflationBps: 200 },
      horizonYears: 30,
    })
    expect(result.implemented).toBe(false)
    expect(result.omissions.length).toBeGreaterThan(0)
    expect(result).not.toHaveProperty('projection')
    expect(JSON.stringify(result)).not.toMatch(/\d{5,}/)
  })
})