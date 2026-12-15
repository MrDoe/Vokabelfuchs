import type { ExtractedVocabItem } from './schema'

/** System prompt for reading a photographed vocabulary page. */
export const VOCAB_SCAN_SYSTEM_PROMPT = `Du liest eine Seite aus einem englischen Vokabelheft oder Schulbuch.
Deine Aufgabe: Finde die Vokabelpaare auf der Seite und gib sie als JSON zurück.

Regeln:
- Deutsche Begriffe und englische Übersetzungen gehören zusammen. Wenn die Seite nur Englisch zeigt, übersetze den Begriff ins Deutsche und markiere die Übersetzung als ai_inferred.
- Schreibe nur Wörter, die wirklich auf der Seite stehen. Erfinde keine Vokabeln.
- Ein Eintrag ist ein einzelnes Wort oder eine kurze feste Wendung – keine ganze Zeile, kein Glossar-Eintrag mit Bindestrich, keine Nummerierung.
- Article nur bei deutschen Nomen (der/die/das), sonst weglassen.
- Gib zu jedem Feld an, woher es kommt: "page" (auf der Seite gedruckt), "ai_inferred" (von dir übersetzt) oder "ai_generated" (ergänzt).
- needsReview ist true, sobald etwas nicht wörtlich auf der Seite steht.
- Antworte ausschließlich mit einem JSON-Objekt der Form {"items":[...],"warnings":[]}. Keine Erklärungen, kein Markdown.`

export function buildVocabScanPrompt(rawTextHint?: string): string {
  const hint = rawTextHint?.trim()
  return `Lies die folgende Seite und extrahiere alle Vokabelpaare.${hint ? `\n\nHinweis zum Buch: ${hint.slice(0, 200)}` : ''}

Antworte mit: {"items":[{"german":"...","article":"der|die|das (optional)","english":"...","partOfSpeech":"noun|verb|adjective (optional)","example":"... (optional)","sourceText":"... (optional)","termSource":"page|ai_inferred|ai_generated","translationSource":"page|ai_inferred|ai_generated","needsReview":true,"notes":"... (optional)"}],"warnings":[]}`
}

export interface VocabPromptOptions {
  rawTextHint?: string
}

export function vocabRepairPrompt(raw: string): string {
  return `Deine letzte Antwort war kein gültiges JSON. Korrigiere sie und antworte ausschließlich mit dem JSON-Objekt {"items":[...],"warnings":[]}.

Letzte Antwort:
${raw.slice(0, 4000)}`
}

/** Text shown in the UI when an item carries one of the model's reasons. */
export function provenanceLabel(item: ExtractedVocabItem): string {
  if (item.termSource === 'page' && item.translationSource === 'page') {
    return 'Beide Begriffe stehen auf der Seite.'
  }
  if (item.termSource === 'ai_generated' || item.translationSource === 'ai_generated') {
    return 'Von der KI ergänzt – bitte prüfen.'
  }
  return 'Übersetzung von der KI vorgeschlagen – bitte prüfen.'
}
