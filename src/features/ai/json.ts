import { AiError } from './client'

/**
 * Find balanced JSON objects in a possibly chatty response. Braces inside
 * strings and prose must not become the start of the slice we try to parse.
 */
function jsonCandidates(raw: string): string[] {
  const candidates: string[] = []
  for (let start = 0; start < raw.length; start += 1) {
    if (raw[start] !== '{') continue
    let depth = 0
    let inString = false
    let escaped = false
    for (let index = start; index < raw.length; index += 1) {
      const char = raw[index]
      if (inString) {
        if (escaped) escaped = false
        else if (char === '\\') escaped = true
        else if (char === '"') inString = false
        continue
      }
      if (char === '"') inString = true
      else if (char === '{') depth += 1
      else if (char === '}') {
        depth -= 1
        if (depth === 0) {
          candidates.push(raw.slice(start, index + 1))
          break
        }
      }
    }
  }
  return candidates
}

/** Pull the first parseable JSON object out of a possibly chatty model response. */
export function extractJson(raw: string): unknown {
  const value = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim()
  for (const candidate of jsonCandidates(value)) {
    try {
      const parsed: unknown = JSON.parse(candidate)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    } catch {
      // A brace in the surrounding prose – try the next candidate.
    }
  }
  throw new AiError('Die KI hat kein gültiges JSON-Objekt geliefert.')
}
