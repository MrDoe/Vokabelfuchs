import { ArrowLeft, GraduationCap, LockKey } from '@phosphor-icons/react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useSettings } from '../features/settings/store'
import { InlineNote } from './ui'

/** Session flag shared by the teacher area and the settings screen. */
export const TEACHER_UNLOCK_KEY = 'vokabelfuchs-teacher'

export function isTeacherUnlocked(): boolean {
  return sessionStorage.getItem(TEACHER_UNLOCK_KEY) === '1'
}

/**
 * PIN gate for the areas only adults should open. The PIN is a guard against
 * accidental taps, not a cryptographic lock.
 */
export function PinGate({
  title,
  description,
  submitLabel,
  hint = 'Standard-PIN: 1234',
  icon,
  onUnlock,
}: {
  title: string
  description: string
  submitLabel: string
  hint?: string
  icon?: ReactNode
  onUnlock: () => void
}) {
  const settings = useSettings()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = pin.trim()
    if (value !== settings.pin) {
      setError('Diese PIN passt nicht. Versuch es noch einmal.')
      setPin('')
      return
    }
    sessionStorage.setItem(TEACHER_UNLOCK_KEY, '1')
    onUnlock()
  }

  return (
    <div className="mx-auto max-w-md space-y-4 pt-6">
      <div className="clay-card p-6 text-center sm:p-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-primary-soft text-primary">
          {icon ?? <GraduationCap size={32} weight="fill" />}
        </div>
        <h1 className="mt-4 font-display text-2xl font-extrabold">{title}</h1>
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">{description}</p>

        <form onSubmit={submit} className="mt-5 space-y-3 text-left">
          <label className="block">
            <span className="label">PIN</span>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              value={pin}
              onChange={(event) => {
                setPin(event.target.value)
                setError(null)
              }}
              className="field text-center text-xl tracking-[0.4em]"
              placeholder="••••"
              autoFocus
            />
          </label>
          {error && <InlineNote tone="danger">{error}</InlineNote>}
          <button type="submit" className="btn-primary w-full">
            <LockKey size={18} /> {submitLabel}
          </button>
        </form>
        <p className="mt-4 text-xs text-muted">{hint}</p>
      </div>
      <a
        href="#/"
        className="mx-auto flex w-fit items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-primary"
      >
        <ArrowLeft size={18} /> Zurück zum Vokabeltrainer
      </a>
    </div>
  )
}
