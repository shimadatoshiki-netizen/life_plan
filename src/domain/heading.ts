export const STARTER_HEADINGS = ['住居費', '通信費', '保険料', '食費', '日用品', '光熱費'] as const

const RULES: { heading: string; words: string[] }[] = [
  { heading: '通信費', words: ['スマホ', '携帯', 'ネット', '通信', '電話'] },
  { heading: '住居費', words: ['家賃', '住居', '住宅'] },
  { heading: '食費', words: ['スーパー', '外食'] },
  { heading: '光熱費', words: ['電気', 'ガス', '水道', '光熱'] },
  { heading: '保険料', words: ['保険'] },
  { heading: '日用品', words: ['日用品', '雑貨'] },
]

export function expenseHeadings(used: string[]): string[] {
  const starters = new Set<string>(STARTER_HEADINGS)
  const extra = [...new Set(used.map((heading) => heading.trim()).filter((heading) => heading !== '' && !starters.has(heading)))]
  extra.sort((left, right) => left.localeCompare(right, 'ja'))
  return [...STARTER_HEADINGS, ...extra]
}

export function suggestHeading(name: string, previous: { name: string; group: string }[]): string {
  const trimmed = name.trim()
  if (trimmed === '') return ''
  const known = new Set(expenseHeadings(previous.map((item) => item.group)))
  if (known.has(trimmed)) return ''
  const same = [...previous].reverse().find((item) => item.name.trim() === trimmed)
  if (same) return same.group.trim()
  const folded = trimmed.toLowerCase()
  for (const rule of RULES) {
    if (rule.words.some((word) => folded.includes(word.toLowerCase()))) return rule.heading
  }
  return ''
}
