import { Cards, GearSix, GraduationCap } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { routeToPath, type Route } from '../lib/router'
import { cx } from '../lib/cx'

const NAV = [
  { path: '/', label: 'Vokabeln', icon: Cards, match: 'vocab' },
  { path: '/lehrer/vokabeln', label: 'Lehrer', icon: GraduationCap, match: 'teacher' },
  { path: '/einstellungen', label: 'Einstellungen', icon: GearSix, match: 'settings' },
] as const

function isActive(route: Route, match: string): boolean {
  return route.name === match
}

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const teacherPath =
    route.name === 'teacher' ? routeToPath(route) : '/lehrer/vokabeln'

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-white"
      >
        Zum Inhalt springen
      </a>

      <header className="sticky top-0 z-30 border-b border-border/70 bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-page py-2 pt-safe">
          <a href="#/" className="flex min-w-0 items-center gap-2.5" aria-label="Vokabelfuchs – Startseite">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-xl shadow-clay-sm" aria-hidden>
              🦊
            </span>
            <span className="min-w-0">
              <span className="block truncate font-display text-lg font-extrabold leading-none">Vokabelfuchs</span>
              <span className="hidden text-[11px] font-semibold uppercase tracking-widest text-muted sm:block">
                Deutsch → Englisch
              </span>
            </span>
          </a>

          <nav className="ml-auto hidden items-center gap-1 sm:flex" aria-label="Hauptnavigation">
            {NAV.map((item) => {
              const Icon = item.icon
              const active = isActive(route, item.match)
              const href =
                item.match === 'teacher' && route.name === 'teacher'
                  ? `#${teacherPath}`
                  : `#${item.path}`
              return (
                <a
                  key={item.match}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cx(
                    'inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors',
                    active ? 'bg-primary-soft text-primary-deep' : 'text-ink-soft hover:bg-white/70',
                  )}
                >
                  <Icon size={18} weight={active ? 'fill' : 'regular'} aria-hidden />
                  {item.label}
                </a>
              )
            })}
          </nav>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl px-page pb-28 pt-4 sm:pb-12 sm:pt-6">
        {children}
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-paper/95 pb-safe backdrop-blur-md sm:hidden"
        aria-label="Hauptnavigation"
      >
        <div className="grid grid-cols-3">
          {NAV.map((item) => {
            const Icon = item.icon
            const active = isActive(route, item.match)
            const href =
              item.match === 'teacher' && route.name === 'teacher'
                ? `#${teacherPath}`
                : `#${item.path}`
            return (
              <a
                key={item.match}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold',
                  active ? 'text-primary' : 'text-muted',
                )}
              >
                <Icon size={22} weight={active ? 'fill' : 'regular'} aria-hidden />
                {item.label}
              </a>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
