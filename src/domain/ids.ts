export function createId(): string {
  return crypto.randomUUID()
}

export function nowIso(now = new Date()): string {
  return now.toISOString()
}
