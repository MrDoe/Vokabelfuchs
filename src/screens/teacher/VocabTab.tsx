import { CheckCircle, PencilSimple, Plus, Trash, Warning } from '@phosphor-icons/react'
import { useState } from 'react'
import { cx } from '../../lib/cx'
import {
  checkVocabAnswers,
  VERDICT_LABEL,
  type VocabCheckResult,
} from '../../features/vocab/check'
import {
  assignVocabSet,
  removeVocabItem,
  removeVocabSet,
  renameVocabSet,
  saveVocabItems,
  updateVocabItem,
  useVocab,
  useVocabAnswers,
} from '../../features/vocab/repository'
import { useSettings } from '../../features/settings/store'
import { useProviders } from '../../lib/hooks'
import type { VocabCard } from '../../lib/types'

export function VocabTab() {
  const vocab = useVocab()
  const answers = useVocabAnswers()
  const providers = useProviders()
  const settings = useSettings()
  const [newCard, setNewCard] = useState<{
    german: string
    article: '' | 'der' | 'die' | 'das'
    english: string
  }>({ german: '', article: '', english: '' })
  const [addMessage, setAddMessage] = useState('')
  const [newSet, setNewSet] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({ german: '', article: '', english: '' })
  const [checkSet, setCheckSet] = useState('')
  const [checking, setChecking] = useState(false)
  const [results, setResults] = useState<Record<string, VocabCheckResult>>({})
  const [checkError, setCheckError] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  const setNames = [...new Set(vocab.map((card) => card.setId).filter((id): id is string => !!id))]
    .sort((a, b) => a.localeCompare(b, 'de-DE'))

  function activeProfile() {
    return providers.find((provider) => provider.id === settings.activeProviderId) ?? providers[0]
  }

  async function perform(action: () => Promise<void>) {
    if (actionBusy) return
    setActionBusy(true)
    setActionError('')
    try {
      await action()
    } catch (cause) {
      console.error('Änderung konnte nicht gespeichert werden.', cause)
      setActionError(
        cause instanceof Error
          ? `Änderung konnte nicht gespeichert werden: ${cause.message}`
          : 'Änderung konnte nicht gespeichert werden. Bitte erneut versuchen.',
      )
    } finally {
      setActionBusy(false)
    }
  }

  async function addCard() {
    const german = newCard.german.trim()
    const english = newCard.english.trim()
    if (!german || !english) return
    await saveVocabItems([
      {
        german,
        english,
        article: newCard.article || undefined,
        termSource: 'page',
        translationSource: 'page',
        needsReview: false,
      },
    ])
    setNewCard({ german: '', article: '', english: '' })
    setAddMessage(`„${german}“ hinzugefügt.`)
  }

  async function createSet() {
    const name = newSet.trim()
    if (!name || setNames.includes(name)) return
    const unassigned = vocab.filter((card) => !card.setId).map((card) => card.id)
    await assignVocabSet(unassigned, name)
    setNewSet('')
  }

  function startEdit(card: VocabCard) {
    setEditingId(card.id)
    setEditForm({ german: card.german, article: card.article ?? '', english: card.english })
  }

  async function saveEdit() {
    if (!editingId) return
    const original = vocab.find((card) => card.id === editingId)
    if (!original) return
    await updateVocabItem({
      ...original,
      german: editForm.german.trim() || original.german,
      article: editForm.article.trim() || undefined,
      english: editForm.english.trim() || original.english,
      needsReview: false,
      reviewedAt: Date.now(),
    })
    setEditingId(null)
  }

  async function runCheck() {
    const profile = activeProfile()
    if (!profile) {
      setCheckError('Bitte zuerst in der KI-Anbindung einen Anbieter anlegen.')
      return
    }
    if (profile.decisionEnabled !== true) {
      setCheckError(
        'Für diesen Anbieter ist die Handschriftprüfung nicht aktiviert. Aktiviere „Handschrift-Hinweise mit System One“ in der KI-Anbindung oder übe mit der Tastatur.',
      )
      return
    }
    const targets = vocab.filter(
      (card) => (!checkSet || card.setId === checkSet) && (answers[card.id]?.strokes.length ?? 0) > 0,
    )
    if (targets.length === 0) {
      setCheckError('Für diese Auswahl liegt noch keine handschriftliche Antwort vor.')
      return
    }
    setChecking(true)
    setCheckError('')
    setResults({})
    try {
      setResults(await checkVocabAnswers(profile, targets, answers))
    } catch (cause) {
      setCheckError(cause instanceof Error ? cause.message : 'Die Prüfung ist fehlgeschlagen.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="space-y-4">
      {actionError && (
        <p className="flex items-start gap-2 rounded-2xl bg-danger-soft p-3 text-sm text-danger">
          <Warning size={17} className="mt-0.5 shrink-0" /> {actionError}
        </p>
      )}
      <section className="clay-card space-y-3 p-5">
        <div>
          <h2 className="text-lg font-bold">Vokabel hinzufügen</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Ohne Scan oder KI: Trage ein deutsches Wort und die englische Übersetzung direkt ein.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-[1.2fr_auto_1.2fr_auto]">
          <input
            className="field !py-2 text-sm"
            placeholder="Deutsch"
            value={newCard.german}
            onChange={(event) => setNewCard({ ...newCard, german: event.target.value })}
            aria-label="Deutsch"
          />
          <select
            className="field !w-auto !py-2 text-sm"
            value={newCard.article}
            onChange={(event) =>
              setNewCard({ ...newCard, article: event.target.value as typeof newCard.article })
            }
            aria-label="Artikel"
          >
            <option value="">ohne Artikel</option>
            <option value="der">der</option>
            <option value="die">die</option>
            <option value="das">das</option>
          </select>
          <input
            className="field !py-2 text-sm"
            placeholder="Englisch"
            value={newCard.english}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={(event) => setNewCard({ ...newCard, english: event.target.value })}
            aria-label="Englisch"
          />
          <button
            type="button"
            className="btn-primary !min-h-10 !px-3 text-xs"
            onClick={() => void perform(addCard)}
            disabled={actionBusy || !newCard.german.trim() || !newCard.english.trim()}
          >
            <Plus size={16} /> Hinzufügen
          </button>
        </div>
        {addMessage && <p className="text-sm font-semibold text-success">{addMessage}</p>}
      </section>

      <section className="clay-card space-y-3 p-5">
        <div>
          <h2 className="text-lg font-bold">Vokabel-Sets</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Ein Set fasst Vokabeln zusammen, die gemeinsam geübt werden. Beim Üben werden die
            Lösungen angezeigt, sobald alle Wörter des Sets beantwortet sind; optional prüft ein
            Entscheidungsmodell die Handschrift.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            className="field flex-1"
            placeholder="Name des neuen Sets"
            value={newSet}
            onChange={(event) => setNewSet(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void perform(createSet)
            }}
          />
          <button
            type="button"
            className="btn-primary"
            onClick={() => void perform(createSet)}
            disabled={actionBusy}
          >
            Set anlegen
          </button>
        </div>
        <p className="text-xs text-muted">
          Ein neues Set übernimmt alle Vokabeln, die noch keinem Set zugeordnet sind.
        </p>
        <div className="space-y-2">
          {setNames.map((name) => {
            const count = vocab.filter((card) => card.setId === name).length
            return (
              <div key={name} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/70 p-3">
                {renaming === name ? (
                  <input
                    className="field flex-1"
                    value={renameValue}
                    onChange={(event) => setRenameValue(event.target.value)}
                    aria-label="Neuer Set-Name"
                  />
                ) : (
                  <span className="flex-1 font-semibold">
                    {name} <span className="text-xs text-muted">({count})</span>
                  </span>
                )}
                {renaming === name ? (
                  <>
                    <button
                      type="button"
                      className="btn-primary !min-h-9 !px-3 text-xs"
                      onClick={() =>
                        void perform(async () => {
                          await renameVocabSet(name, renameValue.trim() || name)
                          setRenaming(null)
                        })
                      }
                      disabled={actionBusy}
                    >
                      Speichern
                    </button>
                    <button
                      type="button"
                      className="btn-ghost !min-h-9 !px-3 text-xs"
                      onClick={() => setRenaming(null)}
                    >
                      Abbrechen
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn-ghost !min-h-9 !px-3 text-xs"
                      onClick={() => {
                        setRenaming(name)
                        setRenameValue(name)
                      }}
                    >
                      Umbenennen
                    </button>
                    <button
                      type="button"
                      className="btn-ghost !min-h-9 !px-3 text-xs text-danger"
                      onClick={() => void perform(() => removeVocabSet(name))}
                      disabled={actionBusy}
                    >
                      Auflösen
                    </button>
                  </>
                )}
              </div>
            )
          })}
          {setNames.length === 0 && <p className="text-sm text-muted">Noch keine Sets angelegt.</p>}
        </div>
      </section>

      <section className="clay-card space-y-2 p-5">
        <h2 className="text-lg font-bold">Vokabeln bearbeiten</h2>
        <p className="text-xs text-muted">
          Nur für Lehrkräfte: Hier stehen die Lösungen und du kannst sie korrigieren.
        </p>
        {vocab.map((card) => (
          <div key={card.id} className="rounded-2xl border border-border bg-white/70 p-3">
            {editingId === card.id ? (
              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  className="field !py-2 text-sm"
                  value={editForm.german}
                  onChange={(event) => setEditForm({ ...editForm, german: event.target.value })}
                  aria-label="Deutsch"
                />
                <input
                  className="field !py-2 text-sm"
                  value={editForm.article}
                  onChange={(event) => setEditForm({ ...editForm, article: event.target.value })}
                  aria-label="Artikel"
                />
                <input
                  className="field !py-2 text-sm"
                  value={editForm.english}
                  onChange={(event) => setEditForm({ ...editForm, english: event.target.value })}
                  aria-label="Englisch"
                />
                <div className="flex gap-2 sm:col-span-3">
                  <button
                    type="button"
                    className="btn-primary !min-h-9 !px-3 text-xs"
                    onClick={() => void perform(saveEdit)}
                    disabled={actionBusy}
                  >
                    Speichern
                  </button>
                  <button
                    type="button"
                    className="btn-ghost !min-h-9 !px-3 text-xs"
                    onClick={() => setEditingId(null)}
                  >
                    Abbrechen
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex-1 font-semibold">
                  {card.article ? `${card.article} ` : ''}
                  {card.german} <span className="text-muted">→</span> {card.english}
                </span>
                <select
                  className="field !min-h-9 !w-auto !py-1 text-xs"
                  value={card.setId ?? ''}
                  onChange={(event) => {
                    const value = event.target.value
                    void perform(() => assignVocabSet([card.id], value || undefined))
                  }}
                  disabled={actionBusy}
                  aria-label={`Set für ${card.german}`}
                >
                  <option value="">ohne Set</option>
                  {setNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-ghost !min-h-9 !px-3 text-xs"
                  onClick={() => startEdit(card)}
                >
                  <PencilSimple size={15} /> Bearbeiten
                </button>
                <button
                  type="button"
                  className="btn-ghost !min-h-9 !px-3 text-xs text-danger"
                  onClick={() => void perform(() => removeVocabItem(card.id))}
                  disabled={actionBusy}
                >
                  <Trash size={15} />
                </button>
              </div>
            )}
          </div>
        ))}
        {vocab.length === 0 && <p className="text-sm text-muted">Noch keine Vokabeln gescannt.</p>}
      </section>

      <section className="clay-card space-y-3 p-5">
        <div>
          <h2 className="text-lg font-bold">Handschrift prüfen (optional)</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Die geschriebene Antwort wird als Bild an das Entscheidungsmodell
            <span className="font-mono"> jev-1.13-free </span> geschickt. Dafür muss der Anbieter
            System One unter <span className="font-mono">/systemone</span> unterstützen und in der
            KI-Anbindung aktiviert sein. Das Ergebnis ist ein Hinweis für dich – das Kind entscheidet
            weiter selbst, ob es gewusst hat.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            className="field !w-auto flex-1"
            value={checkSet}
            onChange={(event) => setCheckSet(event.target.value)}
            aria-label="Set für die Prüfung"
          >
            <option value="">alle Sets</option>
            {setNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn-primary"
            onClick={() => void runCheck()}
            disabled={checking || !activeProfile()}
          >
            {checking ? 'Prüfe …' : 'Handschrift prüfen'}
          </button>
        </div>
        {checkError && (
          <p className="flex items-start gap-2 rounded-2xl bg-danger-soft p-3 text-sm text-danger">
            <Warning size={17} className="mt-0.5 shrink-0" /> {checkError}
          </p>
        )}
        {Object.entries(results).map(([id, result]) => {
          const card = vocab.find((item) => item.id === id)
          if (!card) return null
          return (
            <div key={id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/70 p-3 text-sm">
              <span className="flex-1 font-semibold">{card.german}</span>
              <span
                className={cx(
                  'badge',
                  result.verdict === 'correct' && 'bg-success-soft text-success',
                  result.verdict === 'wrong' && 'bg-danger-soft text-danger',
                  result.verdict === 'unclear' && 'bg-secondary-soft text-muted',
                )}
              >
                {VERDICT_LABEL[result.verdict]}
              </span>
              <span className="font-mono text-xs text-muted">
                {typeof result.probability === 'number' ? result.probability.toFixed(2) : '–'}
              </span>
              {result.verdict === 'correct' && <CheckCircle size={16} className="text-success" />}
            </div>
          )
        })}
      </section>
    </div>
  )
}
