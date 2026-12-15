import { z } from 'zod'

/**
 * Wire contract for a scanned textbook page. Deliberately much smaller than
 * the case generator: the model only has to find German→English word pairs.
 *
 * As in WordQuest, a translation the model wrote is never treated as printed
 * evidence. `needsReview` cannot be switched off by the model for anything
 * that is not visibly on the page.
 */
export const vocabProvenanceSchema = z.enum(['page', 'ai_inferred', 'ai_generated'])

export const extractedVocabItemSchema = z.object({
  german: z.string().min(1).max(80),
  article: z.enum(['der', 'die', 'das']).optional(),
  english: z.string().min(1).max(80),
  partOfSpeech: z.string().max(40).optional(),
  example: z.string().max(240).optional(),
  sourceText: z.string().max(120).optional(),
  termSource: vocabProvenanceSchema.default('page'),
  translationSource: vocabProvenanceSchema.default('ai_inferred'),
  needsReview: z.boolean().default(true),
  notes: z.string().max(300).optional(),
})

export const vocabExtractionSchema = z.object({
  items: z.array(extractedVocabItemSchema).min(1).max(200),
  warnings: z.array(z.string().max(220)).max(20).default([]),
})

export type ExtractedVocabItem = z.infer<typeof extractedVocabItemSchema>
export type VocabExtraction = z.infer<typeof vocabExtractionSchema>

const MAX_ITEMS = 200

function cleanString(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim().replace(/\s+/g, ' ')
  if (!trimmed) return undefined
  return trimmed.slice(0, max)
}

/**
 * Turn untrusted model output into something the schema can validate.
 * Invalid items are dropped rather than guessed; a translation that was not
 * printed on the page is always flagged for review.
 */
export function normalizeVocabPayload(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { items: [] }
  const payload = value as Record<string, unknown>
  const rawItems = Array.isArray(payload.items) ? payload.items : []
  const seen = new Set<string>()
  const items: Record<string, unknown>[] = []

  for (const raw of rawItems.slice(0, MAX_ITEMS)) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const row = raw as Record<string, unknown>
    const german = cleanString(row.german, 80)
    const english = cleanString(row.english, 80)
    // A glossary line joined by a dash ("word – translation") is not a word.
    if (!german || !english || german.includes('–') || german.includes(' - ')) continue
    const key = german.toLocaleLowerCase('de-DE')
    if (seen.has(key)) continue
    seen.add(key)

    const articleRaw = cleanString(row.article, 4)?.toLocaleLowerCase('de-DE')
    const termSource = ['page', 'ai_inferred', 'ai_generated'].includes(String(row.termSource))
      ? String(row.termSource)
      : 'page'
    const translationSource = ['page', 'ai_inferred', 'ai_generated'].includes(
      String(row.translationSource),
    )
      ? String(row.translationSource)
      : 'ai_inferred'

    const item: Record<string, unknown> = {
      german,
      english,
      termSource,
      translationSource,
      needsReview:
        termSource !== 'page' ||
        translationSource !== 'page' ||
        row.needsReview !== false,
    }
    if (articleRaw === 'der' || articleRaw === 'die' || articleRaw === 'das') {
      item.article = articleRaw
    }
    for (const field of ['partOfSpeech', 'example', 'sourceText', 'notes'] as const) {
      const cleaned = cleanString(row[field], field === 'example' ? 240 : 120)
      if (cleaned) item[field] = cleaned
    }
    items.push(item)
  }

  const warnings = Array.isArray(payload.warnings)
    ? payload.warnings
        .map((entry) => cleanString(entry, 220))
        .filter((entry): entry is string => Boolean(entry))
        .slice(0, 20)
    : []

  return { items, warnings }
}
