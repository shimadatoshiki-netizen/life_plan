import { ACCOUNT_LABEL, CATEGORY_LABEL, KIND_LABEL, LIQUIDITY_LABEL } from './labels.ts'
import type { Asset, CashflowItem } from './types.ts'

export function assetsToCsv(assets: Asset[]): string {
  const header = ['名前', '種類', '口座制度', '金融機関', '残高', '取得額', '評価額', '流動性', '更新日', 'メモ']
  const rows = assets.map((asset) => [
    asset.name,
    CATEGORY_LABEL[asset.category],
    ACCOUNT_LABEL[asset.accountSystem],
    asset.institution,
    asset.balance,
    asset.acquisitionCost,
    asset.marketValue,
    LIQUIDITY_LABEL[asset.liquidity],
    asset.updatedOn,
    asset.withdrawalNote,
  ])
  return toCsv(header, rows)
}

export function cashflowToCsv(items: CashflowItem[]): string {
  const header = ['月', '費目', '名前', '区分', '金額', '状態', '出所']
  const rows = [...items]
    .sort((a, b) => a.month.localeCompare(b.month) || a.name.localeCompare(b.name, 'ja'))
    .map((item) => [
      item.month,
      item.group,
      item.name,
      KIND_LABEL[item.kind],
      item.amount,
      item.status === 'confirmed' ? '確認済み' : '候補',
      sourceLabel(item.source),
    ])
  return toCsv(header, rows)
}

function sourceLabel(source: CashflowItem['source']): string {
  if (source === 'copied') return 'コピー'
  if (source === 'template') return 'テンプレート'
  if (source === 'recurring') return '定期候補'
  return '手入力'
}

function toCsv(header: string[], rows: (string | number)[][]): string {
  const lines = [header, ...rows].map((row) => row.map(cell).join(','))
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

function cell(value: string | number): string {
  const text = String(value)
  if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`
  return text
}
