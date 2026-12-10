import type { AccountSystem, AssetCategory, Liquidity } from './types.ts'

export type InstitutionKind = 'bank' | 'broker' | 'bank_or_broker' | 'exchange' | 'mutual'

export interface AssetFormProfile {
  institution: InstitutionKind | null
  accounts: AccountSystem[] | null
  accountDefault: AccountSystem
  liquidityFixed: Liquidity | null
  liquidityDefault: Liquidity
  amount: 'balance' | 'valuation'
  note: boolean
  section: string | null
  institutionLabel: string
}

export interface AssetDraft {
  category: AssetCategory
  accountSystem: AccountSystem
  institution: string
  balance: string
  acquisitionCost: string
  marketValue: string
  liquidity: Liquidity
  withdrawalNote: string
}

export const OTHER_INSTITUTION = '__other__'

const BANKS = [
  'ゆうちょ銀行',
  '三菱UFJ銀行',
  '三井住友銀行',
  'みずほ銀行',
  'りそな銀行',
  '楽天銀行',
  'PayPay銀行',
  '住信SBIネット銀行',
  'auじぶん銀行',
  'ソニー銀行',
  'イオン銀行',
]

const BROKERS = [
  'SBI証券',
  '楽天証券',
  'マネックス証券',
  '松井証券',
  'auカブコム証券',
  '三菱UFJ eスマート証券',
  '野村證券',
  '大和証券',
]

const EXCHANGES = ['bitFlyer', 'Coincheck', 'GMOコイン', 'bitbank']

const MUTUALS = ['都道府県民共済', 'こくみん共済 coop', 'CO・OP共済', 'JA共済']

const PROFILES: Record<AssetCategory, AssetFormProfile> = {
  cash: {
    institution: null,
    accounts: null,
    accountDefault: 'none',
    liquidityFixed: 'immediate',
    liquidityDefault: 'immediate',
    amount: 'balance',
    note: false,
    section: null,
    institutionLabel: '金融機関',
  },
  ordinary_deposit: {
    institution: 'bank',
    accounts: null,
    accountDefault: 'general',
    liquidityFixed: 'immediate',
    liquidityDefault: 'immediate',
    amount: 'balance',
    note: false,
    section: '口座情報',
    institutionLabel: '金融機関',
  },
  time_deposit: {
    institution: 'bank',
    accounts: null,
    accountDefault: 'general',
    liquidityFixed: 'restricted',
    liquidityDefault: 'restricted',
    amount: 'balance',
    note: true,
    section: '口座情報',
    institutionLabel: '金融機関',
  },
  stock: {
    institution: 'broker',
    accounts: ['general', 'nisa', 'specified'],
    accountDefault: 'specified',
    liquidityFixed: null,
    liquidityDefault: 'restricted',
    amount: 'valuation',
    note: true,
    section: '口座情報',
    institutionLabel: '金融機関',
  },
  fund: {
    institution: 'bank_or_broker',
    accounts: ['general', 'nisa', 'ideco', 'specified'],
    accountDefault: 'nisa',
    liquidityFixed: null,
    liquidityDefault: 'restricted',
    amount: 'valuation',
    note: true,
    section: '口座情報',
    institutionLabel: '金融機関',
  },
  bond: {
    institution: 'broker',
    accounts: ['general', 'nisa', 'specified'],
    accountDefault: 'specified',
    liquidityFixed: null,
    liquidityDefault: 'restricted',
    amount: 'valuation',
    note: true,
    section: '口座情報',
    institutionLabel: '金融機関',
  },
  crypto: {
    institution: 'exchange',
    accounts: null,
    accountDefault: 'none',
    liquidityFixed: null,
    liquidityDefault: 'restricted',
    amount: 'valuation',
    note: true,
    section: '取引所',
    institutionLabel: '取引所',
  },
  mutual_aid: {
    institution: 'mutual',
    accounts: null,
    accountDefault: 'none',
    liquidityFixed: 'illiquid',
    liquidityDefault: 'illiquid',
    amount: 'valuation',
    note: true,
    section: '口座情報',
    institutionLabel: '共済',
  },
  retirement: {
    institution: 'bank_or_broker',
    accounts: ['general', 'ideco', 'none'],
    accountDefault: 'none',
    liquidityFixed: null,
    liquidityDefault: 'illiquid',
    amount: 'valuation',
    note: true,
    section: '口座情報',
    institutionLabel: '金融機関',
  },
  other: {
    institution: null,
    accounts: null,
    accountDefault: 'none',
    liquidityFixed: null,
    liquidityDefault: 'illiquid',
    amount: 'valuation',
    note: true,
    section: null,
    institutionLabel: '金融機関',
  },
  liability: {
    institution: 'bank',
    accounts: null,
    accountDefault: 'none',
    liquidityFixed: 'illiquid',
    liquidityDefault: 'illiquid',
    amount: 'balance',
    note: true,
    section: '借入先',
    institutionLabel: '金融機関',
  },
}

export function assetFormProfile(category: AssetCategory): AssetFormProfile {
  return PROFILES[category]
}

export function institutionGroups(
  kind: InstitutionKind,
  saved: string[] = [],
): { label: string; names: string[] }[] {
  const groups =
    kind === 'bank'
      ? [{ label: '銀行', names: BANKS }]
      : kind === 'broker'
        ? [{ label: '証券会社', names: BROKERS }]
        : kind === 'bank_or_broker'
          ? [
              { label: '銀行', names: BANKS },
              { label: '証券会社', names: BROKERS },
            ]
          : kind === 'exchange'
            ? [{ label: '取引所', names: EXCHANGES }]
            : [{ label: '共済', names: MUTUALS }]
  const known = new Set(groups.flatMap((group) => group.names))
  const extra = [...new Set(saved.map((name) => name.trim()).filter((name) => name !== '' && !known.has(name)))].sort()
  return extra.length > 0 ? [...groups, { label: '登録済み', names: extra }] : groups
}

export function savedInstitutions(
  assets: { category: AssetCategory; institution: string }[],
  kind: InstitutionKind,
): string[] {
  return assets
    .filter((asset) => sameInstitutionKind(assetFormProfile(asset.category).institution, kind))
    .map((asset) => asset.institution)
}

function sameInstitutionKind(left: InstitutionKind | null, right: InstitutionKind): boolean {
  if (left === null) return false
  if (left === right) return true
  return right === 'bank_or_broker' && (left === 'bank' || left === 'broker')
}

export function applyCategory<T extends AssetDraft>(form: T, category: AssetCategory): T {
  const next = assetFormProfile(category)
  const prev = assetFormProfile(form.category)
  const accountSystem = next.accounts && prev.accounts?.includes(form.accountSystem) && next.accounts.includes(form.accountSystem)
    ? form.accountSystem
    : next.accountDefault
  let liquidity = next.liquidityFixed ?? (form.category === category ? form.liquidity : next.liquidityDefault)
  if (accountSystem === 'ideco' && next.liquidityFixed === null) liquidity = 'illiquid'
  let institution = form.institution
  if (next.institution === null) institution = category === 'cash' ? '手元' : ''
  else if (prev.institution === null && (institution === '' || institution === '手元')) institution = ''
  let balance = form.balance
  let acquisitionCost = form.acquisitionCost
  let marketValue = form.marketValue
  if (next.amount === 'valuation' && marketValue === '' && balance !== '') {
    marketValue = balance
    if (acquisitionCost === '') acquisitionCost = balance
  }
  if (next.amount === 'balance' && balance === '' && marketValue !== '') balance = marketValue
  return { ...form, category, accountSystem, liquidity, institution, balance, acquisitionCost, marketValue }
}

export function applyAccount<T extends AssetDraft>(form: T, accountSystem: AccountSystem): T {
  const profile = assetFormProfile(form.category)
  if (profile.liquidityFixed) return { ...form, accountSystem }
  const liquidity = accountSystem === 'ideco' ? 'illiquid' : form.liquidity === 'illiquid' ? 'restricted' : form.liquidity
  return { ...form, accountSystem, liquidity }
}
