import { decisionVerdict, systemOneDecision } from '../ai/decision'
import type { AnswerValue, ProviderProfile, VocabCard } from '../../lib/types'
import { strokesToDataUrl } from './inkImage'

export interface VocabCheckResult {
  verdict: 'correct' | 'wrong' | 'unclear'
  probability?: number
}

export const VERDICT_LABEL: Record<VocabCheckResult['verdict'], string> = {
  correct: 'wahrscheinlich richtig',
  wrong: 'wahrscheinlich falsch',
  unclear: 'unklar',
}

/**
 * One Jev decision per handwritten answer of a set. Used both by the teacher's
 * optional review and by the normal practice flow, where it replaces the
 * manual "Lösung zeigen" button.
 */
export async function checkVocabAnswers(
  profile: ProviderProfile,
  cards: VocabCard[],
  answers: Record<string, AnswerValue>,
): Promise<Record<string, VocabCheckResult>> {
  const targets = cards.filter((card) => (answers[card.id]?.strokes?.length ?? 0) > 0)
  const pairs = await Promise.all(
    targets.map(async (card) => {
      const reply = await systemOneDecision(
        profile,
        [
          {
            type: 'text',
            text: `Ein Kind sollte die englische Übersetzung des deutschen Wortes „${card.german}" schreiben. Das Bild zeigt die Handschrift.`,
          },
          { type: 'image_url', image_url: { url: strokesToDataUrl(answers[card.id].strokes) } },
        ],
        {
          matches: {
            type: 'noul',
            instructions: `Steht in der Handschrift das korrekte englische Wort „${card.english}"?`,
          },
        },
      )
      const probability = reply.answers.matches?.noul
      return [card.id, { verdict: decisionVerdict(probability), probability }] as const
    }),
  )
  return Object.fromEntries(pairs)
}
