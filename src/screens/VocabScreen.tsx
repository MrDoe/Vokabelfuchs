import { ArrowRight, Camera, CheckCircle, Eye, PencilSimple, Trash, Warning } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EmptyState, StatCard, cx } from '../components/ui'
import { useSettings } from '../features/settings/store'
import { scanVocabPage } from '../features/vocab/extract'
import {
  checkVocabAnswers,
  VERDICT_LABEL,
  type VocabCheckResult,
} from '../features/vocab/check'
import {
  filledInkCount,
  groupVocabIntoUnits,
  isUnitComplete,
} from '../features/vocab/sets'
import { VocabInkAnswer } from '../features/vocab/VocabInkAnswer'
import { provenanceLabel } from '../features/vocab/prompt'
import {
  recordVocabPractice,
  saveVocabInk,
  saveVocabItems,
  useVocab,
  useVocabAnswers,
} from '../features/vocab/repository'
import type { ExtractedVocabItem } from '../features/vocab/schema'
import { compareGermanWords } from '../lib/text'
import { useProviders } from '../lib/hooks'
import type { Stroke } from '../lib/types'

type Tab = 'scan' | 'practice'
type ScanPhase = 'idle' | 'ready' | 'reading' | 'done' | 'error'
type Draft = ExtractedVocabItem & { keep: boolean }

export function VocabScreen() {
  const settings = useSettings()
  const providers = useProviders()
  const activeModel =
    providers.find((provider) => provider.id === settings.activeProviderId)?.model ?? providers[0]?.model
  const vocab = useVocab()
  const answers = useVocabAnswers()
  const [tab, setTab] = useState<Tab>('scan')

  // Scan state -------------------------------------------------------------
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const previewRef = useRef<string | null>(null)
  const [scanPhase, setScanPhase] = useState<ScanPhase>('idle')
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [repaired, setRepaired] = useState(false)
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [savedCount, setSavedCount] = useState(0)

  // Practice state ---------------------------------------------------------
  const [practiceIndex, setPracticeIndex] = useState(0)
  const [inkByCard, setInkByCard] = useState<Record<string, Stroke[]>>({})
  const [checkResults, setCheckResults] = useState<Record<string, VocabCheckResult>>({})
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState('')
  const checkedKeyRef = useRef<string | null>(null)

  const mastered = vocab.filter((card) => card.mastered).length
  const units = useMemo(
    () => groupVocabIntoUnits(vocab.filter((card) => !card.mastered)),
    [vocab],
  )
  const unit = units[practiceIndex % units.length]
  const filled = unit ? filledInkCount(unit, inkByCard) : 0
  const isComplete = unit ? isUnitComplete(unit, inkByCard) : false

  // Existing handwriting is loaded when the unit changes; later db updates
  // must not reset strokes while the child is still writing.
  const answersRef = useRef(answers)
  useEffect(() => {
    answersRef.current = answers
  }, [answers])
  useEffect(() => {
    if (!unit) return
    const initial: Record<string, Stroke[]> = {}
    for (const card of unit.cards) initial[card.id] = answersRef.current[card.id]?.strokes ?? []
    setInkByCard(initial)
    setCheckResults({})
    setCheckError('')
    setChecking(false)
    // Reset only when the practice unit changes, not on every ink save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit?.key])

  // No "Lösung zeigen" button: once the whole unit has ink, the handwriting is
  // checked automatically and the decision result reveals the answers.
  useEffect(() => {
    if (!unit || !isComplete) return
    const key = unit.key
    if (checkedKeyRef.current === key) return
    checkedKeyRef.current = key

    const profile = providers.find((item) => item.id === settings.activeProviderId) ?? providers[0]
    if (!profile) {
      setCheckError('Kein Anbieter konfiguriert – die Lösungen werden ohne Prüfung angezeigt.')
      return
    }
    let cancelled = false
    setChecking(true)
    void checkVocabAnswers(profile, unit.cards, answersRef.current)
      .then((results) => {
        if (!cancelled) setCheckResults(results)
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setCheckError(cause instanceof Error ? cause.message : 'Die Prüfung ist fehlgeschlagen.')
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
    // Re-check only when the unit or its completeness changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit?.key, isComplete])

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    }
  }, [])

  function onFile(selected: File | undefined): void {
    if (!selected) return
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    const url = URL.createObjectURL(selected)
    previewRef.current = url
    setPreview(url)
    setFile(selected)
    setDrafts([])
    setWarnings([])
    setSavedCount(0)
    setError('')
    setScanPhase('ready')
  }

  async function runScan(): Promise<void> {
    if (!file) return
    setScanPhase('reading')
    setError('')
    setProgress('')
    try {
      const result = await scanVocabPage(file, setProgress)
      setDrafts(result.items.map((item) => ({ ...item, keep: true })))
      setWarnings(result.warnings)
      setRepaired(result.repaired)
      setScanPhase('done')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Der Scan ist fehlgeschlagen.')
      setScanPhase('error')
    }
  }

  async function importSelected(): Promise<void> {
    const chosen = drafts.filter((draft) => draft.keep)
    if (chosen.length === 0) return
    const count = await saveVocabItems(
      chosen.map((draft) => ({
        german: draft.german,
        article: draft.article,
        english: draft.english,
        partOfSpeech: draft.partOfSpeech,
        example: draft.example,
        sourceText: draft.sourceText,
        termSource: draft.termSource,
        translationSource: draft.translationSource,
        needsReview: draft.needsReview,
        notes: draft.notes,
      })),
    )
    setSavedCount(count)
    setDrafts([])
    setFile(null)
    setPreview(null)
    setScanPhase('idle')
    setTab('practice')
  }

  function changeInk(id: string, strokes: Stroke[]): void {
    setInkByCard((current) => ({ ...current, [id]: strokes }))
    void saveVocabInk(id, strokes)
  }

  function nextUnit(): void {
    setPracticeIndex((index) => index + 1)
  }

  function markUnit(value: boolean): void {
    if (!unit) return
    for (const card of unit.cards) void recordVocabPractice(card.id, value)
    nextUnit()
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Vokabelfuchs</p>
          <h1 className="mt-1 text-3xl font-extrabold">Deutsch → Englisch</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Buchseite fotografieren, Vokabeln übernehmen und die englische Übersetzung mit dem Apple Pencil schreiben.
          </p>
        </div>
        <div className="flex gap-1 rounded-2xl border border-border bg-white/70 p-1">
          {(
            [
              ['scan', 'Scannen'],
              ['practice', 'Üben'],
            ] as Array<[Tab, string]>
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              aria-pressed={tab === value}
              className={cx(
                'min-h-10 rounded-xl px-4 text-sm font-semibold',
                tab === value ? 'bg-primary text-white' : 'text-ink-soft',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="grid gap-2 sm:grid-cols-3">
        <StatCard icon={<PencilSimple size={20} />} label="Vokabeln" value={`${vocab.length}`} tone="blue" />
        <StatCard icon={<CheckCircle size={20} weight="fill" />} label="Sicher" value={`${mastered}`} tone="green" />
        <StatCard icon={<ArrowRight size={20} />} label="Noch am Üben" value={`${vocab.length - mastered}`} tone="amber" />
      </div>

      {tab === 'scan' ? (
        <section className="clay-card space-y-4 p-5">
          <div>
            <h2 className="text-lg font-bold">Seite einscannen</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Die KI liest die Vokabeln vom Foto. Danach kannst du die Liste kurz prüfen, bevor du sie übernimmst.
            </p>
            <p className="mt-2 text-xs text-muted">
              {activeModel ? (
                <>
                  Modell: <span className="font-mono">{activeModel}</span> ·{' '}
                </>
              ) : null}
              <a className="underline" href="#/lehrer/ai">in der KI-Anbindung ändern</a>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <label className="btn-primary cursor-pointer">
              <Camera size={18} /> Kamera öffnen
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(event) => onFile(event.target.files?.[0])}
              />
            </label>
            <label className="btn-ghost cursor-pointer">
              Foto auswählen
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => onFile(event.target.files?.[0])}
              />
            </label>
          </div>

          {preview && (
            <div className="space-y-3">
              <img
                src={preview}
                alt="Foto der Vokabelseite"
                className="max-h-72 w-full rounded-2xl border border-border object-contain"
              />
              <button
                type="button"
                className="btn-primary"
                onClick={() => void runScan()}
                disabled={scanPhase === 'reading'}
              >
                {scanPhase === 'reading' ? 'Liest die Seite …' : 'Vokabeln lesen'}
              </button>
              {scanPhase === 'reading' && <p className="text-sm text-ink-soft" aria-live="polite">{progress}</p>}
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-2xl bg-danger-soft p-3 text-sm text-danger">
              <Warning size={18} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {repaired && <p className="text-xs text-muted">Die KI musste ihre Antwort einmal korrigieren – bitte besonders prüfen.</p>}
          {warnings.map((warning, index) => (
            <p key={index} className="text-xs text-muted">Hinweis: {warning}</p>
          ))}

          {drafts.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold">{drafts.length} Vokabeln gefunden</h3>
                <button
                  type="button"
                  className="btn-ghost !min-h-9 !px-3 text-xs"
                  onClick={() => setDrafts((items) => items.map((item) => ({ ...item, keep: !item.keep })))}
                >
                  Auswahl umkehren
                </button>
              </div>
              <div className="space-y-2">
                {drafts.map((draft, index) => (
                  <div key={`${draft.german}-${index}`} className="clay-soft flex flex-wrap items-start gap-2 rounded-2xl p-3">
                    <label className="flex min-h-9 items-center gap-2 pr-1">
                      <input
                        type="checkbox"
                        checked={draft.keep}
                        onChange={(event) =>
                          setDrafts((items) =>
                            items.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, keep: event.target.checked } : item,
                            ),
                          )
                        }
                      />
                      <span className="sr-only">{draft.german} übernehmen</span>
                    </label>
                    <div className="grid flex-1 gap-2 sm:grid-cols-2">
                      <label className="block">
                        <span className="label !mb-1 !text-xs">Deutsch</span>
                        <input
                          className="field !py-2 text-sm"
                          value={draft.german}
                          onChange={(event) =>
                            setDrafts((items) =>
                              items.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, german: event.target.value } : item,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="block">
                        <span className="label !mb-1 !text-xs">Englisch</span>
                        <input
                          className="field !py-2 text-sm"
                          value={draft.english}
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          onChange={(event) =>
                            setDrafts((items) =>
                              items.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, english: event.target.value } : item,
                              ),
                            )
                          }
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      aria-label={`${draft.german} entfernen`}
                      className="btn-icon !min-h-9 !min-w-9 text-muted hover:text-danger"
                      onClick={() => setDrafts((items) => items.filter((_, itemIndex) => itemIndex !== index))}
                    >
                      <Trash size={16} />
                    </button>
                    {draft.needsReview && (
                      <p className="w-full text-xs text-muted">{provenanceLabel(draft)}</p>
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn-primary w-full"
                onClick={() => void importSelected()}
                disabled={!drafts.some((draft) => draft.keep)}
              >
                <CheckCircle size={18} /> Auswahl übernehmen
              </button>
            </div>
          )}

          {savedCount > 0 && <p className="text-sm font-semibold text-success">{savedCount} Vokabeln übernommen.</p>}
        </section>
      ) : (
        <section className="space-y-4">
          {!unit ? (
            <EmptyState
              icon={<PencilSimple size={26} />}
              title={vocab.length === 0 ? 'Noch keine Vokabeln' : 'Alle Vokabeln sitzen!'}
              description={
                vocab.length === 0
                  ? 'Scanne zuerst eine Buchseite und übernimm die gefundenen Vokabeln.'
                  : 'Du hast jede Vokabel als sicher markiert. Neue kommen mit dem nächsten Scan dazu.'
              }
              action={
                <button type="button" className="btn-primary" onClick={() => setTab('scan')}>
                  Seite scannen <ArrowRight size={17} />
                </button>
              }
            />
          ) : (
            <div className="clay-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-muted">
                <span>
                  {unit.setId ? `Set „${unit.setId}"` : 'Einzelne Vokabel'} ·{' '}
                  {(practiceIndex % units.length) + 1} von {units.length} offenen Einheiten
                </span>
                <span>
                  {filled}/{unit.cards.length} ausgefüllt
                </span>
              </div>

              <div className="space-y-3">
                {unit.cards.map((card) => (
                  <div
                    key={card.id}
                    className="rounded-3xl border-2 border-primary/20 bg-gradient-to-br from-primary-soft/70 to-white p-4 text-center"
                  >
                    <p className="text-xs font-bold uppercase tracking-widest text-muted">Schreibe auf Englisch</p>
                    <p className="mt-2 font-display text-3xl font-extrabold">
                      {card.article ? <span className="text-primary">{card.article} </span> : null}
                      {card.german}
                    </p>
                    {card.needsReview && (
                      <p className="mt-1 text-xs text-muted">Noch nicht geprüft – bitte mit dem Buch vergleichen.</p>
                    )}
                    <div className="mt-3 text-left">
                      <span className="label">Deine Antwort mit dem Apple Pencil</span>
                      <VocabInkAnswer
                        strokes={inkByCard[card.id] ?? []}
                        onChange={(strokes) => changeInk(card.id, strokes)}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {!isComplete ? (
                <p className="text-center text-xs text-muted">
                  Noch {unit.cards.length - filled} von {unit.cards.length} Wörtern offen.
                </p>
              ) : checking ? (
                <p className="flex items-center justify-center gap-2 text-sm font-semibold text-primary" aria-live="polite">
                  <Eye size={18} /> Die Handschrift wird geprüft …
                </p>
              ) : (
                <div className="space-y-3" aria-live="polite">
                  {checkError && <p className="text-center text-xs text-muted">{checkError}</p>}
                  {unit.cards.map((card) => {
                    const result = checkResults[card.id]
                    return (
                      <div key={card.id} className="rounded-2xl bg-success-soft p-3 text-center">
                        <p className="text-xs font-bold uppercase tracking-widest text-success">
                          {card.article ? `${card.article} ` : ''}
                          {card.german}
                        </p>
                        <p className="mt-1 font-display text-2xl font-extrabold text-success">{card.english}</p>
                        {result && (
                          <p className="mt-1 text-xs font-semibold text-success">
                            {VERDICT_LABEL[result.verdict]}
                            {typeof result.probability === 'number' ? ` · ${result.probability.toFixed(2)}` : ''}
                          </p>
                        )}
                        {card.example && <p className="mt-1 text-sm italic text-ink-soft">„{card.example}"</p>}
                      </div>
                    )
                  })}
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" className="btn-ghost" onClick={() => markUnit(false)}>
                      Noch üben
                    </button>
                    <button type="button" className="btn-primary" onClick={() => markUnit(true)}>
                      <CheckCircle size={18} /> Gewusst
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {vocab.length > 0 && (
            <div className="clay-soft space-y-2 p-4">
              <h2 className="text-sm font-bold">Alle Vokabeln</h2>
              {vocab
                .slice()
                .sort((a, b) => compareGermanWords(a.german, b.german))
                .map((item) => (
                  <div key={item.id} className="rounded-2xl border border-border bg-white/70 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex-1 font-semibold">
                        {item.article ? `${item.article} ` : ''}
                        {item.german}
                      </span>
                      {item.setId && <span className="badge bg-primary-soft text-primary">{item.setId}</span>}
                      {item.needsReview && <span className="text-xs text-muted">prüfen</span>}
                      {item.mastered && <span className="text-xs text-success">sicher</span>}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
