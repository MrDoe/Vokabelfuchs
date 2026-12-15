import { GearSix, Trash, WarningCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { PinGate, isTeacherUnlocked } from '../components/PinGate'
import { InlineNote, Modal, Segmented } from '../components/ui'
import { clearLearningData } from '../lib/db'
import { useSettings } from '../features/settings/store'

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  description: string
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <p className="text-sm font-bold">{label}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-primary' : 'bg-border'
        }`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
            checked ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  )
}

export function SettingsScreen() {
  const settings = useSettings()

  const [pinCurrent, setPinCurrent] = useState('')
  const [pinNext, setPinNext] = useState('')
  const [pinRepeat, setPinRepeat] = useState('')
  const [pinMessage, setPinMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [cleared, setCleared] = useState(false)
  const [unlocked, setUnlocked] = useState(isTeacherUnlocked)

  function changePin() {
    if (pinCurrent !== settings.pin) {
      setPinMessage({ ok: false, text: 'Die aktuelle PIN ist nicht korrekt.' })
      return
    }
    if (pinNext.trim().length < 4) {
      setPinMessage({ ok: false, text: 'Die neue PIN braucht mindestens 4 Zeichen.' })
      return
    }
    if (pinNext !== pinRepeat) {
      setPinMessage({ ok: false, text: 'Die neue PIN wurde nicht gleich eingegeben.' })
      return
    }
    settings.update({ pin: pinNext })
    setPinCurrent('')
    setPinNext('')
    setPinRepeat('')
    setPinMessage({ ok: true, text: 'PIN gespeichert.' })
  }

  async function clearData() {
    await clearLearningData()
    setConfirmClear(false)
    setCleared(true)
  }

  if (!unlocked) {
    return (
      <PinGate
        title="Einstellungen"
        description="Dieser Bereich ist für Lehrkräfte und Eltern gedacht. Mit der PIN öffnest du Darstellung und Datenverwaltung."
        submitLabel="Einstellungen öffnen"
        hint="Standard-PIN: 1234"
        icon={<GearSix size={32} weight="fill" />}
        onUnlock={() => setUnlocked(true)}
      />
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Für Eltern und Lehrkräfte</p>
        <h1 className="mt-1 text-3xl font-extrabold">Einstellungen</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Einstellungen werden nur lokal in diesem Browser gespeichert. Es gibt keinen Server und keine Cloud.
        </p>
      </header>

      <section className="clay-card divide-y divide-border px-5 py-2">
        <h2 className="py-3 text-lg font-bold">Darstellung</h2>
        <div className="py-3">
          <p className="mb-2 text-sm font-bold">Schriftgröße</p>
          <Segmented
            label="Schriftgröße"
            value={String(settings.fontScale)}
            options={[
              { value: '1', label: 'Normal' },
              { value: '1.1', label: 'Groß' },
              { value: '1.2', label: 'Sehr groß' },
            ]}
            onChange={(value) => settings.update({ fontScale: Number(value) })}
          />
        </div>
        <Toggle
          checked={settings.reducedMotion}
          onChange={(value) => settings.update({ reducedMotion: value })}
          label="Bewegungen reduzieren"
          description="Schaltet Animationen und Übergänge weitgehend ab."
        />
      </section>

      <section className="clay-card divide-y divide-border px-5 py-2">
        <h2 className="py-3 text-lg font-bold">Lehrerbereich</h2>
        <div className="space-y-3 py-3">
          <p className="text-xs leading-relaxed text-muted">
            Die PIN schützt den Lehrerbereich vor versehentlichem Öffnen. Sie ist kein sicherer Schutz
            gegen technisch versierte Kinder. Standard-PIN: 1234.
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="block">
              <span className="label">Aktuelle PIN</span>
              <input
                type="password"
                inputMode="numeric"
                value={pinCurrent}
                onChange={(event) => setPinCurrent(event.target.value)}
                className="field"
                autoComplete="current-password"
              />
            </label>
            <label className="block">
              <span className="label">Neue PIN</span>
              <input
                type="password"
                inputMode="numeric"
                value={pinNext}
                onChange={(event) => setPinNext(event.target.value)}
                className="field"
                autoComplete="new-password"
              />
            </label>
            <label className="block">
              <span className="label">Neue PIN wiederholen</span>
              <input
                type="password"
                inputMode="numeric"
                value={pinRepeat}
                onChange={(event) => setPinRepeat(event.target.value)}
                className="field"
                autoComplete="new-password"
              />
            </label>
          </div>
          <button type="button" className="btn-primary" onClick={changePin}>
            PIN ändern
          </button>
          {pinMessage && <InlineNote tone={pinMessage.ok ? 'success' : 'danger'}>{pinMessage.text}</InlineNote>}
        </div>
      </section>

      <section className="clay-card space-y-3 px-5 py-4">
        <h2 className="text-lg font-bold">Daten</h2>
        <p className="text-sm text-ink-soft">
          Vokabeln und handschriftliche Antworten liegen in der lokalen Datenbank dieses Browsers.
          Beim Löschen der Websitedaten verschwinden sie ebenfalls.
        </p>
        {cleared && <InlineNote tone="success">Alle Vokabeln und Antworten wurden gelöscht.</InlineNote>}
        <button type="button" className="btn-ghost text-danger" onClick={() => setConfirmClear(true)}>
          <Trash size={18} /> Lerndaten löschen
        </button>
      </section>

      <section className="clay-card space-y-2 px-5 py-4">
        <h2 className="text-lg font-bold">Über Vokabelfuchs</h2>
        <p className="text-sm leading-relaxed text-ink-soft">
          Vokabelfuchs ist eine eigenständige, offline-fähige Vokabeltrainer-App: Buchseite fotografieren,
          Vokabeln per Vision-KI lesen, übernehmen und die englische Übersetzung mit dem Apple Pencil schreiben.
        </p>
        <p className="text-xs text-muted">Version 0.1.0 · keine Cloud · keine Werbung</p>
        <div className="flex items-start gap-2 rounded-2xl bg-secondary-soft/60 p-3 text-xs text-warning">
          <WarningCircle size={18} className="mt-0.5 shrink-0" weight="fill" />
          <p>
            KI-Schlüssel werden nur lokal gespeichert und ausschließlich an den von dir konfigurierten
            Anbieter gesendet. Verwende nach Möglichkeit einen Schlüssel mit Ausgabenlimit.
          </p>
        </div>
      </section>

      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Lerndaten wirklich löschen?"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setConfirmClear(false)}>
              Abbrechen
            </button>
            <button type="button" className="btn-primary !bg-danger" onClick={() => void clearData()}>
              Endgültig löschen
            </button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-ink-soft">
          Gelöscht werden alle Vokabeln und alle handschriftlichen Antworten. Die KI-Einstellungen
          und die PIN bleiben erhalten.
        </p>
      </Modal>
    </div>
  )
}
