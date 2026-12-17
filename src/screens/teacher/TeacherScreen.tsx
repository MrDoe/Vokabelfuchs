import { Cards, LockKey, Plugs } from '@phosphor-icons/react'
import { useState } from 'react'
import { PinGate } from '../../components/PinGate'
import { cx } from '../../lib/cx'
import { isTeacherUnlocked, lockTeacher } from '../../features/settings/session'
import { routeToPath, type TeacherTab } from '../../lib/router'
import { AiTab } from './AiTab'
import { VocabTab } from './VocabTab'

const TABS: Array<{ id: TeacherTab; label: string; icon: typeof Cards }> = [
  { id: 'vokabeln', label: 'Vokabeln', icon: Cards },
  { id: 'ai', label: 'KI-Anbindung', icon: Plugs },
]

export function TeacherScreen({ tab }: { tab: TeacherTab }) {
  const [unlocked, setUnlocked] = useState(isTeacherUnlocked)

  if (!unlocked) {
    return (
      <PinGate
        title="Lehrerbereich"
        description="Hier verwaltest du Vokabel-Sets, korrigierst Einträge und richtest die KI-Anbindung ein. Die PIN schützt vor versehentlichem Öffnen – sie ist kein sicherer Schutz gegen technisch versierte Kinder."
        submitLabel="Lehrerbereich öffnen"
        hint="Standard-PIN: 1234 – änderbar in den Einstellungen."
        onUnlock={() => setUnlocked(true)}
      />
    )
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Für Eltern und Lehrkräfte</p>
          <h1 className="mt-1 text-3xl font-extrabold">Lehrerbereich</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Vokabeln verwalten, Sets anlegen und die KI-Anbindung einrichten. Alles bleibt auf diesem Gerät.
          </p>
        </div>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            lockTeacher()
            setUnlocked(false)
          }}
        >
          <LockKey size={18} /> Sperren
        </button>
      </header>

      <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-border bg-white/70 p-1" aria-label="Lehrerbereich">
        {TABS.map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <a
              key={item.id}
              href={`#${routeToPath({ name: 'teacher', tab: item.id })}`}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors',
                active ? 'bg-primary text-white shadow-clay-sm' : 'text-ink-soft hover:bg-primary-soft/60',
              )}
            >
              <Icon size={18} weight={active ? 'fill' : 'regular'} />
              {item.label}
            </a>
          )
        })}
      </nav>

      {tab === 'vokabeln' && <VocabTab />}
      {tab === 'ai' && <AiTab />}
    </div>
  )
}
