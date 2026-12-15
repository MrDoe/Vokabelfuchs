import Dexie, { type Table } from 'dexie'
import type { ProviderProfile, VocabAnswer, VocabCard } from './types'

/** Local-only IndexedDB for Vokabelfuchs. Nothing leaves the device unless an AI provider is called. */
export class VokabelfuchsDB extends Dexie {
  providers!: Table<ProviderProfile, string>
  vocab!: Table<VocabCard, string>
  vocabInk!: Table<VocabAnswer, string>

  constructor() {
    super('vokabelfuchs')
    this.version(1).stores({
      providers: 'id, createdAt',
      vocab: 'id, savedAt, mastered, needsReview, setId',
      vocabInk: 'vocabId, updatedAt',
    })
  }
}

export const db = new VokabelfuchsDB()

export async function clearLearningData(): Promise<void> {
  await db.transaction('rw', [db.vocab, db.vocabInk], async () => {
    await db.vocab.clear()
    await db.vocabInk.clear()
  })
}
