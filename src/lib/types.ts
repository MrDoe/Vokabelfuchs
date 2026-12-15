/** Domain model for Vokabelfuchs. */

export interface StrokePoint {
  /** Normalised 0 … 1 coordinates. */
  x: number
  y: number
  /** Pressure 0 … 1. */
  p: number
}

export interface Stroke {
  id: string
  tool: 'pen' | 'highlighter'
  color: string
  width: number
  points: StrokePoint[]
}

/** Where a vocabulary field came from: printed on the page or inferred by the model. */
export type VocabProvenance = 'page' | 'ai_inferred' | 'ai_generated'

/**
 * A German→English vocabulary pair captured from a photographed book page.
 * `german` is the prompt shown in practice; `english` is the handwritten answer.
 */
export interface VocabCard {
  /** Stable id, derived from the German term so repeated scans update instead of duplicate. */
  id: string
  german: string
  article?: string
  english: string
  partOfSpeech?: string
  example?: string
  sourceText?: string
  termSource: VocabProvenance
  translationSource: VocabProvenance
  /** Optional practice set: vocabulary in the same set is trained together. */
  setId?: string
  /** AI-suggested fields must be checked before they are treated as fact. */
  needsReview: boolean
  seen: number
  savedAt: number
  reviewedAt?: number
  mastered: boolean
}

/** Durable handwriting for one vocabulary card (the English answer). */
export interface VocabAnswer {
  vocabId: string
  strokes: Stroke[]
  updatedAt: number
}

export interface ProviderProfile {
  id: string
  name: string
  /** OpenAI-compatible base URL, e.g. https://api.openai.com/v1 */
  baseURL: string
  apiKey: string
  model: string
  temperature: number
  jsonMode: boolean
  /** Optional `reasoning_effort` sent to the provider; omit for its default. */
  reasoningEffort?: string
  /** Optional output-token cap; omit for automatic limits. */
  maxOutputTokens?: number
  /** Which request field carries the output cap; omit to choose automatically. */
  outputTokenParam?: 'max_tokens' | 'max_completion_tokens'
  createdAt: number
  updatedAt: number
  lastTest?: { ok: boolean; message: string; at: number; models?: string[] }
}

export interface AppSettings {
  pin: string
  activeProviderId?: string
  fontScale: number
  reducedMotion: boolean
}
