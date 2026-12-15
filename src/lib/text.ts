/** German A-Z order, case-insensitive first and exact as a tie-breaker. */
export function compareGermanWords(a: string, b: string): number {
  return (
    a.localeCompare(b, 'de-DE', { sensitivity: 'base' }) ||
    a.localeCompare(b, 'de-DE')
  )
}

export function newId(prefix = ''): string {
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return prefix ? `${prefix}-${id}` : id
}
