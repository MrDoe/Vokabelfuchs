import { z } from 'zod'
import { db } from '../../lib/db'
import type { VocabAnswer, VocabCard } from '../../lib/types'

export const BACKUP_FORMAT = 'vokabelfuchs-backup'
export const BACKUP_VERSION = 1
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024
const MAX_ENTRIES = 20_000
const MAX_STROKES = 5_000
const MAX_POINTS = 20_000

export class BackupError extends Error {}

const pointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  p: z.number().min(0).max(1),
})

const strokeSchema = z.object({
  id: z.string().min(1).max(200),
  tool: z.enum(['pen', 'highlighter']),
  color: z.string().min(1).max(64),
  width: z.number().positive().max(100),
  points: z.array(pointSchema).max(MAX_POINTS),
})

const provenanceSchema = z.enum(['page', 'ai_inferred', 'ai_generated'])

const vocabCardSchema = z.object({
  id: z.string().min(1).max(300),
  german: z.string().min(1).max(300),
  article: z.string().max(20).optional(),
  english: z.string().min(1).max(300),
  partOfSpeech: z.string().max(100).optional(),
  example: z.string().max(1_000).optional(),
  sourceText: z.string().max(1_000).optional(),
  termSource: provenanceSchema,
  translationSource: provenanceSchema,
  setId: z.string().max(300).optional(),
  needsReview: z.boolean(),
  seen: z.number().int().min(0),
  savedAt: z.number().finite(),
  reviewedAt: z.number().finite().optional(),
  mastered: z.boolean(),
})

const vocabAnswerSchema = z.object({
  vocabId: z.string().min(1).max(300),
  strokes: z.array(strokeSchema).max(MAX_STROKES),
  text: z.string().max(2_000).optional(),
  updatedAt: z.number().finite(),
})

const backupSchema = z
  .object({
    format: z.literal(BACKUP_FORMAT),
    version: z.literal(BACKUP_VERSION),
    exportedAt: z.number().finite(),
    vocab: z.array(vocabCardSchema).max(MAX_ENTRIES),
    answers: z.array(vocabAnswerSchema).max(MAX_ENTRIES),
  })
  .superRefine((value, context) => {
    const vocabIds = new Set<string>()
    value.vocab.forEach((card, index) => {
      if (vocabIds.has(card.id)) {
        context.addIssue({
          code: 'custom',
          message: 'Doppelte Vokabel-ID.',
          path: ['vocab', index, 'id'],
        })
      }
      vocabIds.add(card.id)
    })
    const answerIds = new Set<string>()
    value.answers.forEach((answer, index) => {
      if (answerIds.has(answer.vocabId)) {
        context.addIssue({
          code: 'custom',
          message: 'Doppelte Antwort-ID.',
          path: ['answers', index, 'vocabId'],
        })
      }
      answerIds.add(answer.vocabId)
    })
  })

export type VokabelfuchsBackup = z.infer<typeof backupSchema>

/**
 * Snapshot only learning data: vocabulary cards (including progress and set
 * names) plus typed/handwritten answers. Provider credentials and settings
 * stay out of the export on purpose.
 */
export async function createBackup(): Promise<VokabelfuchsBackup> {
  return db.transaction('r', [db.vocab, db.vocabInk], async () => {
    const vocab = (await db.vocab.toArray()) as VocabCard[]
    const answers = (await db.vocabInk.toArray()) as VocabAnswer[]
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: Date.now(),
      vocab,
      answers,
    }
  })
}

export function serializeBackup(backup: VokabelfuchsBackup): string {
  return JSON.stringify(backup, null, 2)
}

export function parseBackup(raw: string): VokabelfuchsBackup {
  if (new TextEncoder().encode(raw).byteLength > MAX_BACKUP_BYTES) {
    throw new BackupError('Die Sicherungsdatei ist zu groß (maximal 10 MB).')
  }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new BackupError('Die Sicherungsdatei ist kein gültiges JSON.')
  }
  const parsed = backupSchema.safeParse(data)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const path = issue?.path.length ? ` (${issue.path.join('.')})` : ''
    throw new BackupError(`Die Sicherungsdatei ist ungültig oder beschädigt${path}.`)
  }
  return parsed.data
}

export async function readBackupFile(file: File): Promise<VokabelfuchsBackup> {
  if (file.size > MAX_BACKUP_BYTES) {
    throw new BackupError('Die Sicherungsdatei ist zu groß (maximal 10 MB).')
  }
  return parseBackup(await file.text())
}

/** Replace all learning data atomically; settings and provider credentials stay untouched. */
export async function restoreBackup(backup: VokabelfuchsBackup): Promise<void> {
  const parsed = parseBackup(JSON.stringify(backup))
  await db.transaction('rw', [db.vocab, db.vocabInk], async () => {
    await db.vocab.clear()
    await db.vocabInk.clear()
    if (parsed.vocab.length > 0) await db.vocab.bulkPut(parsed.vocab as VocabCard[])
    if (parsed.answers.length > 0) await db.vocabInk.bulkPut(parsed.answers as VocabAnswer[])
  })
}

export function backupFilename(date = new Date()): string {
  return `vokabelfuchs-backup-${date.toISOString().slice(0, 10)}.json`
}

export function downloadBackup(backup: VokabelfuchsBackup): void {
  const blob = new Blob([serializeBackup(backup)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = backupFilename(new Date(backup.exportedAt))
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
