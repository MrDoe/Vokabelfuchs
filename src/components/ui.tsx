import { CheckCircle, Info, WarningCircle, X, XCircle } from '@phosphor-icons/react'
import { useEffect, useId, type ReactNode } from 'react'

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: T; label: string }>
  value: T
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div
      className="inline-flex flex-wrap gap-1 rounded-2xl border border-border bg-white/70 p-1"
      role="group"
      aria-label={label}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          className={cx(
            'min-h-10 rounded-xl px-3 text-sm font-semibold transition-colors',
            value === option.value ? 'bg-primary text-white shadow-clay-sm' : 'text-ink-soft hover:bg-primary-soft/60',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="clay-soft flex flex-col items-center gap-3 px-6 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
        {icon}
      </div>
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="max-w-sm text-sm text-ink-soft">{description}</p>
      {action}
    </div>
  )
}

export function StatCard({
  icon,
  label,
  value,
  hint,
  tone = 'blue',
}: {
  icon: ReactNode
  label: string
  value: string
  hint?: string
  tone?: 'blue' | 'amber' | 'pink' | 'green'
}) {
  const tones = {
    blue: 'bg-primary-soft text-primary',
    amber: 'bg-secondary-soft text-warning',
    pink: 'bg-accent-soft text-accent',
    green: 'bg-success-soft text-success',
  }
  return (
    <div className="clay-soft flex items-center gap-3 px-4 py-3">
      <div className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', tones[tone])}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
        <p className="truncate text-lg font-bold leading-tight">{value}</p>
        {hint && <p className="truncate text-xs text-muted">{hint}</p>}
      </div>
    </div>
  )
}

export function InlineNote({
  tone,
  children,
}: {
  tone: 'success' | 'warning' | 'danger' | 'info'
  children: ReactNode
}) {
  const map = {
    success: { icon: <CheckCircle size={18} weight="fill" />, className: 'bg-success-soft text-success' },
    warning: { icon: <WarningCircle size={18} weight="fill" />, className: 'bg-warning-soft text-warning' },
    danger: { icon: <XCircle size={18} weight="fill" />, className: 'bg-danger-soft text-danger' },
    info: { icon: <Info size={18} weight="fill" />, className: 'bg-primary-soft text-primary' },
  }
  return (
    <div className={cx('flex items-start gap-2 rounded-2xl px-3 py-2 text-sm font-medium', map[tone].className)}>
      <span className="mt-0.5 shrink-0">{map[tone].icon}</span>
      <span>{children}</span>
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  size?: 'md' | 'lg' | 'full'
}) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  const widths = {
    md: 'max-w-lg',
    lg: 'max-w-3xl',
    full: 'max-w-6xl',
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cx(
          'flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-border bg-paper shadow-clay sm:rounded-[28px]',
          widths[size],
        )}
      >
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-lg font-bold">
            {title}
          </h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Schließen">
            <X size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="border-t border-border px-5 py-4 pb-safe">{footer}</div>}
      </div>
    </div>
  )
}
