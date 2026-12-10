import { describe, expect, it } from 'vitest'
import { applyAccount, applyCategory, assetFormProfile, institutionGroups, savedInstitutions } from './assetForm.ts'
import type { AssetDraft } from './assetForm.ts'

function draft(patch: Partial<AssetDraft> = {}): AssetDraft {
  return {
    category: 'ordinary_deposit',
    accountSystem: 'general',
    institution: 'みどり銀行',
    balance: '1000',
    acquisitionCost: '1000',
    marketValue: '1000',
    liquidity: 'immediate',
    withdrawalNote: '',
    ...patch,
  }
}

describe('資産の入力項目', () => {
  it('普通預金は口座情報と残高だけで、口座制度は出さない', () => {
    const profile = assetFormProfile('ordinary_deposit')
    expect(profile.section).toBe('口座情報')
    expect(profile.institution).toBe('bank')
    expect(profile.accounts).toBeNull()
    expect(profile.amount).toBe('balance')
    expect(profile.liquidityFixed).toBe('immediate')
    expect(profile.note).toBe(false)
  })

  it('現金とその他は口座情報を出さない', () => {
    expect(assetFormProfile('cash').section).toBeNull()
    expect(assetFormProfile('cash').accountDefault).toBe('none')
    expect(assetFormProfile('other').section).toBeNull()
    expect(assetFormProfile('other').amount).toBe('valuation')
  })

  it('株式は証券会社と口座制度と評価額を出す', () => {
    const profile = assetFormProfile('stock')
    expect(profile.institution).toBe('broker')
    expect(profile.accounts).toEqual(['general', 'nisa', 'specified'])
    expect(profile.amount).toBe('valuation')
  })

  it('種類を変えると、使わない口座と流動性を合わせる', () => {
    const cash = applyCategory(draft(), 'cash')
    expect(cash.institution).toBe('手元')
    expect(cash.accountSystem).toBe('none')
    expect(cash.liquidity).toBe('immediate')

    const stock = applyCategory(draft({ balance: '500', acquisitionCost: '', marketValue: '' }), 'stock')
    expect(stock.accountSystem).toBe('specified')
    expect(stock.liquidity).toBe('restricted')
    expect(stock.marketValue).toBe('500')
    expect(stock.institution).toBe('みどり銀行')
  })

  it('iDeCoを選ぶと流動性は固定的になる', () => {
    const next = applyAccount(draft({ category: 'fund', liquidity: 'restricted' }), 'ideco')
    expect(next.liquidity).toBe('illiquid')
  })

  it('登録済みの金融機関を候補の後ろに足す', () => {
    const saved = savedInstitutions(
      [{ category: 'ordinary_deposit', institution: 'みどり銀行' }],
      'bank',
    )
    const names = institutionGroups('bank', saved).flatMap((group) => group.names)
    expect(names).toContain('三菱UFJ銀行')
    expect(names).toContain('みどり銀行')
    const bankOnly = savedInstitutions(
      [
        { category: 'ordinary_deposit', institution: 'みどり銀行' },
        { category: 'fund', institution: 'みどり証券' },
      ],
      'bank',
    )
    expect(bankOnly).not.toContain('みどり証券')
  })
})
