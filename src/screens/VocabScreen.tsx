import { ArrowRight, Camera, CheckCircle, Eye, PencilSimple, Trash, Warning } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EmptyState, Segmented, StatCard } from '../components/ui'
import { cx } from '../lib/cx'
import { useSettings } from '../features/settings/store'
import { scanVocabPage } from '../features/vocab/extract'
import {
  checkVocabAnswers,
  VERDICT_LABEL,
  type VocabCheckResult,
} from '../features/vocab/check'
import {
  filledAnswerCount,
  groupVocabIntoUnits,
  isUnitComplete,
} from '../features/vocab/sets'
import { VocabInkAnswer } from '../features/vocab/VocabInkAnswer'
import { VocabTextAnswer } from '../features/vocab/VocabTextAnswer'
import { provenanceLabel } from '../features/vocab/prompt'
import {
  recordVocabUnitPractice,
  saveVocabAnswer,
  saveVocabItems,
  useVocab,
  useVocabAnswersData,
} from '../features/vocab/repository'
import type { ExtractedVocabItem } from '../features/vocab/schema'
import { compareGermanWords } from '../lib/text'
import { useProviders } from '../lib/hooks'
import type { AnswerValue, Stroke, VocabAnswer } from '../lib/types'

type Tab = 'scan' | 'practice'
type ScanPhase = 'idle' | 'ready' | 'reading' | 'done' | 'error'
type Draft = ExtractedVocabItem & { keep: boolean }

function storedAnswer(answer: VocabAnswer | undefined): AnswerValue {
  return { strokes: answer?.strokes ?? [], text: answer?.text ?? '' }
}

export function VocabScreen() {
  const settings = useSettings()
  const providers = useProviders()
  const activeProfile =
    providers.find((provider) => provider.id === settings.activeProviderId) ?? providers[0]
  const activeModel = activeProfile?.model
  const vocab = useVocab()
  const storedAnswers = useVocabAnswersData()
  const [tab, setTab] = useState<Tab>('scan')

  // Scan state -------------------------------------------------------------
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const previewRef = useRef<string | null>(null)
  const scanGenerationRef = useRef(0)
  const [scanPhase, setScanPhase] = useState<ScanPhase>('idle')
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [repaired, setRepaired] = useState(false)
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [savedCount, setSavedCount] = useState(0)
  const [importing, setImporting] = useState(false)
  const importingRef = useRef(false)
  const readingRef = useRef(false)
  const [importError, setImportError] = useState('')

  // Practice state ---------------------------------------------------------
  const [practiceUnitKey, setPracticeUnitKey] = useState<string | null>(null)
  const [answersByCard, setAnswersByCard] = useState<Record<string, AnswerValue>>({})
  const answersLoaded = storedAnswers !== undefined
  const answersRef = useRef<Record<string, AnswerValue>>({})
  const loadedUnitKeyRef = useRef<string | null>(null)
  const textInputRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const writeQueueRef = useRef<Record<string, Promise<void>>>({})
  const [answerSaveError, setAnswerSaveError] = useState('')
  const [checkResults, setCheckResults] = useState<Record<string, VocabCheckResult>>({})
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState('')
  const [checkNotice, setCheckNotice] = useState('')
  const [checkAttempt, setCheckAttempt] = useState(0)
  const checkRunRef = useRef(0)
  const [marking, setMarking] = useState(false)
  const markingRef = useRef(false)
  const [practiceError, setPracticeError] = useState('')

  const mastered = vocab.filter((card) => card.mastered).length
  const units = useMemo(
    () => groupVocabIntoUnits(vocab.filter((card) => !card.mastered)),
    [vocab],
  )
  const unit = units.find((item) => item.key === practiceUnitKey) ?? units[0]
  const filled = unit ? filledAnswerCount(unit, answersByCard, settings.answerMode) : 0
  const isComplete = unit ? isUnitComplete(unit, answersByCard, settings.answerMode) : false

  // Load both typed and handwritten answers when the practice unit changes.
  // Later database updates for the same unit must not overwrite active input.
  useEffect(() => {
    if (!unit || !storedAnswers) return
    if (loadedUnitKeyRef.current === unit.key) return
    loadedUnitKeyRef.current = unit.key
    checkRunRef.current += 1
    const initial: Record<string, AnswerValue> = {}
    for (const card of unit.cards) initial[card.id] = storedAnswer(storedAnswers[card.id])
    answersRef.current = initial
    setAnswersByCard(initial)
    setCheckResults({})
    setCheckError('')
    setCheckNotice('')
    setChecking(false)
    setPracticeError('')
    setAnswerSaveError('')
  }, [unit, storedAnswers])

  useEffect(() => {
    if (unit) return
    loadedUnitKeyRef.current = null
    answersRef.current = {}
    setAnswersByCard({})
  }, [unit])

  // Once a unit is complete, handwriting may be checked automatically. Text
  // mode never calls the decision service, and failures never block solutions.
  useEffect(() => {
    if (!unit || !isComplete || !answersLoaded) {
      setChecking(false)
      return
    }
    if (settings.answerMode !== 'ink') {
      setChecking(false)
      setCheckError('')
      setCheckNotice('')
      return
    }
    if (!activeProfile || activeProfile.decisionEnabled !== true) {
      setChecking(false)
      setCheckNotice(
        activeProfile
          ? 'Die Handschriftprüfung ist für diesen Anbieter nicht aktiviert – die Lösungen werden ohne Hinweis angezeigt.'
          : 'Kein KI-Anbieter konfiguriert – die Lösungen werden ohne Prüfung angezeigt.',
      )
      return
    }

    const run = ++checkRunRef.current
    let cancelled = false
    setChecking(true)
    setCheckError('')
    setCheckNotice('')
    const snapshot = answersRef.current

    void checkVocabAnswers(activeProfile, unit.cards, snapshot)
      .then((results) => {
        if (!cancelled && checkRunRef.current === run) setCheckResults(results)
      })
      .catch((cause: unknown) => {
        if (!cancelled && checkRunRef.current === run) {
          setCheckError(cause instanceof Error ? cause.message : 'Die Prüfung ist fehlgeschlagen.')
        }
      })
      .finally(() => {
        if (!cancelled && checkRunRef.current === run) setChecking(false)
      })

    return () => {
      cancelled = true
    }
    // The snapshot is intentionally taken when the unit completes, not on every
    // keystroke or persistence update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit?.key, isComplete, settings.answerMode, checkAttempt, activeProfile, answersLoaded])

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    }
  }, [])

  function clearPreview() {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = null
    setPreview(null)
  }

  function onFile(selected: File | undefined): void {
    if (!selected) return
    scanGenerationRef.current += 1
    clearPreview()
    const url = URL.createObjectURL(selected)
    previewRef.current = url
    setPreview(url)
    setFile(selected)
    setDrafts([])
    setWarnings([])
    setSavedCount(0)
    setError('')
    setImportError('')
    setScanPhase('ready')
  }

  async function runScan(): Promise<void> {
    if (!file || readingRef.current) return
    const generation = scanGenerationRef.current
    readingRef.current = true
    setScanPhase('reading')
    setError('')
    setImportError('')
    setProgress('')
    try {
      const result = await scanVocabPage(file, setProgress)
      if (generation !== scanGenerationRef.current) return
      setDrafts(result.items.map((item) => ({ ...item, keep: true })))
      setWarnings(result.warnings)
      setRepaired(result.repaired)
      setScanPhase('done')
    } catch (cause) {
      if (generation !== scanGenerationRef.current) return
      setError(cause instanceof Error ? cause.message : 'Der Scan ist fehlgeschlagen.')
      setScanPhase('error')
    } finally {
      readingRef.current = false
    }
  }

  async function importSelected(): Promise<void> {
    if (importingRef.current) return
    const chosen = drafts.filter((draft) => draft.keep)
    if (chosen.length === 0) return
    importingRef.current = true
    setImporting(true)
    setImportError('')
    try {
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
      scanGenerationRef.current += 1
      setSavedCount(count)
      setDrafts([])
      setFile(null)
      clearPreview()
      setScanPhase('idle')
      setTab('practice')
    } catch (cause) {
      setImportError(
        cause instanceof Error
          ? `Import fehlgeschlagen: ${cause.message}`
          : 'Import fehlgeschlagen. Die Auswahl bleibt erhalten – bitte erneut versuchen.',
      )
    } finally {
      importingRef.current = false
      setImporting(false)
    }
  }

  function queueAnswerSave(id: string, answer: AnswerValue) {
    const previous = writeQueueRef.current[id] ?? Promise.resolve()
    const next = previous
      .catch(() => undefined)
      .then(() => saveVocabAnswer(id, answer))
    writeQueueRef.current[id] = next
    void next
      .then(() => setAnswerSaveError(''))
      .catch((cause: unknown) => {
        console.error('Antwort konnte nicht gespeichert werden.', cause)
        setAnswerSaveError(
          'Eine Antwort konnte nicht gespeichert werden. Prüfe den Speicherplatz und versuche es erneut.',
        )
      })
  }

  function changeAnswer(id: string, patch: Partial<AnswerValue>): void {
    const current = answersRef.current[id] ?? { strokes: [] }
    const next = { ...current, ...patch }
    const all = { ...answersRef.current, [id]: next }
    answersRef.current = all
    setAnswersByCard(all)
    queueAnswerSave(id, next)
  }

  function changeText(id: string, text: string): void {
    changeAnswer(id, { text })
  }

  function changeInk(id: string, strokes: Stroke[]): void {
    changeAnswer(id, { strokes })
  }

  function focusNextText(cardId: string): void {
    if (!unit) return
    const index = unit.cards.findIndex((card) => card.id === cardId)
    for (let nextIndex = index + 1; nextIndex < unit.cards.length; nextIndex += 1) {
      const target = textInputRefs.current[unit.cards[nextIndex].id]
      if (target) {
        target.focus()
        return
      }
    }
  }

  async function markUnit(value: boolean): Promise<void> {
    if (!unit || markingRef.current) return
    markingRef.current = true
    setMarking(true)
    setPracticeError('')
    try {
      await Promise.allSettled(unit.cards.map((card) => writeQueueRef.current[card.id]))
      const currentIndex = units.findIndex((item) => item.key === unit.key)
      const next = units.length > 1 ? units[(currentIndex + 1) % units.length] : undefined
      await recordVocabUnitPractice(
        unit.cards.map((card) => card.id),
        value,
      )
      setPracticeUnitKey(next?.key ?? null)
    } catch (cause) {
      setPracticeError(
        cause instanceof Error
          ? `Bewertung konnte nicht gespeichert werden: ${cause.message}`
          : 'Bewertung konnte nicht gespeichert werden. Bitte erneut versuchen.',
      )
    } finally {
      markingRef.current = false
      setMarking(false)
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Vokabelfuchs</p>
          <h1 className="mt-1 text-3xl font-extrabold">Deutsch → Englisch</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Buchseite fotografieren, Vokabeln übernehmen und die englische Übersetzung mit Tastatur,
            Stift oder Finger schreiben.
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
            {!activeProfile && (
              <p className="mt-2 text-xs text-muted">
                Ohne KI-Anbieter kannst du Vokabeln manuell im Lehrerbereich anlegen und mit der Tastatur üben.
              </p>
            )}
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
                      disabled={importing}
                    >
                      <Trash size={16} />
                    </button>
                    {draft.needsReview && (
                      <p className="w-full text-xs text-muted">{provenanceLabel(draft)}</p>
                    )}
                  </div>
                ))}
              </div>
              {importError && (
                <p className="flex items-start gap-2 rounded-2xl bg-danger-soft p-3 text-sm text-danger">
                  <Warning size={17} className="mt-0.5 shrink-0" /> {importError}
                </p>
              )}
              <button
                type="button"
                className="btn-primary w-full"
                onClick={() => void importSelected()}
                disabled={importing || !drafts.some((draft) => draft.keep)}
              >
                <CheckCircle size={18} /> {importing ? 'Wird übernommen …' : 'Auswahl übernehmen'}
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
                  ? 'Scanne eine Buchseite oder lege Vokabeln manuell an. Mit der Tastatur kannst du sofort üben – ganz ohne KI.'
                  : 'Du hast jede Vokabel als sicher markiert. Neue kommen mit dem nächsten Scan dazu.'
              }
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" className="btn-primary" onClick={() => setTab('scan')}>
                    Seite scannen <ArrowRight size={17} />
                  </button>
                  <a className="btn-ghost" href="#/lehrer/vokabeln">
                    Vokabeln manuell anlegen
                  </a>
                </div>
              }
            />
          ) : (
            <div className="clay-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-muted">
                <span>
                  {unit.setId ? `Set „${unit.setId}"` : 'Einzelne Vokabel'} ·{' '}
                  {units.findIndex((item) => item.key === unit.key) + 1} von {units.length} offenen Einheiten
                </span>
                <span>
                  {filled}/{unit.cards.length} ausgefüllt
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted">Antwort eingeben</span>
                <Segmented
                  label="Antwort eingeben"
                  value={settings.answerMode}
                  options={[
                    { value: 'text', label: 'Tastatur' },
                    { value: 'ink', label: 'Handschrift' },
                  ]}
                  onChange={(value) => settings.update({ answerMode: value })}
                />
              </div>

              {answerSaveError && (
                <p className="flex items-start gap-2 rounded-2xl bg-danger-soft p-3 text-sm text-danger">
                  <Warning size={17} className="mt-0.5 shrink-0" /> {answerSaveError}
                </p>
              )}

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
                      <span className="label">
                        {settings.answerMode === 'text'
                          ? 'Deine Antwort mit der Tastatur'
                          : 'Deine Antwort mit Stift, Maus oder Finger'}
                      </span>
                      {settings.answerMode === 'text' ? (
                        <VocabTextAnswer
                          value={answersByCard[card.id]?.text ?? ''}
                          onChange={(value) => changeText(card.id, value)}
                          ariaLabel={`Englische Übersetzung für ${card.german} eingeben`}
                          disabled={isComplete}
                          onEnter={() => focusNextText(card.id)}
                          inputRef={(element) => {
                            textInputRefs.current[card.id] = element
                          }}
                        />
                      ) : (
                        <VocabInkAnswer
                          strokes={answersByCard[card.id]?.strokes ?? []}
                          onChange={(strokes) => changeInk(card.id, strokes)}
                          disabled={isComplete}
                        />
                      )}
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
                  {checkNotice && <p className="text-center text-xs text-muted">{checkNotice}</p>}
                  {checkError && (
                    <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-danger-soft p-3 text-center text-xs text-danger">
                      <span>{checkError}</span>
                      <button
                        type="button"
                        className="btn-ghost !min-h-8 !px-3 text-xs"
                        onClick={() => setCheckAttempt((attempt) => attempt + 1)}
                      >
                        Erneut prüfen
                      </button>
                    </div>
                  )}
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
                  {practiceError && (
                    <p className="flex items-start gap-2 rounded-2xl bg-danger-soft p-3 text-sm text-danger">
                      <Warning size={17} className="mt-0.5 shrink-0" /> {practiceError}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => void markUnit(false)}
                      disabled={marking}
                    >
                      Noch üben
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => void markUnit(true)}
                      disabled={marking}
                    >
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
