import type { ProviderProfile } from '../../lib/types'
import { AiError, normalizeBaseURL, type ChatContentPart } from './client'

/**
 * Typed decisions via OpenCode Console System One (Jev). The app reaches it
 * through the same OpenCode proxy as chat completions, at `<baseURL>/systemone`.
 * This is a hint for the teacher, never an automatic grade.
 */
export type DecisionType = 'noul' | 'choice' | 'score'

export interface DecisionQuestion {
  type: DecisionType
  instructions: string
  criteria?: Record<string, string> | string[]
}

export interface DecisionAnswer {
  type: DecisionType
  /** Probability that the `noul` statement is true (0 … 1). */
  noul?: number
  choice?: string
  score?: number | string
  [key: string]: unknown
}

export interface DecisionReply {
  model: string
  answers: Record<string, DecisionAnswer>
  usage?: { input_tokens?: number; output_tokens?: number; cost?: number }
}

export interface DecisionOptions {
  model?: string
  timeoutMs?: number
}

export async function systemOneDecision(
  profile: ProviderProfile,
  state: string | ChatContentPart[],
  questions: Record<string, DecisionQuestion>,
  options: DecisionOptions = {},
): Promise<DecisionReply> {
  const base = normalizeBaseURL(profile.baseURL)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 30_000)

  try {
    const response = await fetch(`${base}/systemone`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(profile.apiKey.trim() ? { Authorization: `Bearer ${profile.apiKey.trim()}` } : {}),
      },
      body: JSON.stringify({
        model: options.model ?? 'jev-1.13-free',
        state,
        questions,
      }),
      signal: controller.signal,
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new AiError(
        `Der Entscheidungsdienst antwortet mit HTTP ${response.status}.`,
        detail.slice(0, 400),
        undefined,
        'http',
        response.status,
      )
    }
    const data = (await response.json()) as DecisionReply
    if (!data || typeof data.answers !== 'object' || data.answers === null) {
      throw new AiError(
        'Der Entscheidungsdienst hat keine Antworten geliefert.',
        undefined,
        undefined,
        'json',
      )
    }
    return data
  } catch (error) {
    if (error instanceof AiError) throw error
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new AiError(
        'Der Entscheidungsdienst hat zu lange nicht geantwortet.',
        undefined,
        undefined,
        'timeout',
      )
    }
    throw new AiError(
      'Der Entscheidungsdienst ist nicht erreichbar. Prüfe Base-URL und Proxy.',
      error instanceof Error ? error.message : undefined,
      undefined,
      'network',
    )
  } finally {
    clearTimeout(timeout)
  }
}

/** Teacher-facing verdict; low confidence stays undecided on purpose. */
export function decisionVerdict(probability: number | undefined): 'correct' | 'wrong' | 'unclear' {
  if (typeof probability !== 'number' || !Number.isFinite(probability)) return 'unclear'
  if (probability >= 0.8) return 'correct'
  if (probability <= 0.2) return 'wrong'
  return 'unclear'
}
