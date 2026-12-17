import { Compass } from '@phosphor-icons/react'
import { lazy, Suspense, useLayoutEffect } from 'react'
import { AppShell } from './components/AppShell'
import { EmptyState, InlineNote } from './components/ui'
import { useSettings } from './features/settings/store'
import { useRoute } from './lib/router'

const VocabScreen = lazy(() =>
  import('./screens/VocabScreen').then((module) => ({ default: module.VocabScreen })),
)
const SettingsScreen = lazy(() =>
  import('./screens/SettingsScreen').then((module) => ({ default: module.SettingsScreen })),
)
const TeacherScreen = lazy(() =>
  import('./screens/teacher/TeacherScreen').then((module) => ({ default: module.TeacherScreen })),
)

function RouteLoading() {
  return (
    <div className="clay-soft px-6 py-12 text-center text-sm text-muted" role="status">
      Wird geladen …
    </div>
  )
}

function NotFound() {
  return (
    <EmptyState
      icon={<Compass size={26} />}
      title="Diese Seite gibt es nicht"
      description="Vielleicht hat sich die Adresse geändert."
      action={
        <a href="#/" className="btn-primary">
          Zum Vokabeltrainer
        </a>
      }
    />
  )
}

export function App({ startupWarning }: { startupWarning?: string } = {}) {
  const route = useRoute()
  const settings = useSettings()

  // Display settings live on <html>: rem-based sizes scale through the root font
  // size, while reduced-motion is a data attribute.
  useLayoutEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--app-font-scale', String(settings.fontScale))

    if (settings.reducedMotion) root.dataset.reducedMotion = 'true'
    else delete root.dataset.reducedMotion
  }, [settings.fontScale, settings.reducedMotion])

  return (
    <AppShell route={route}>
      {startupWarning && (
        <div className="mb-4">
          <InlineNote tone="warning">{startupWarning}</InlineNote>
        </div>
      )}
      <Suspense fallback={<RouteLoading />}>
        {route.name === 'vocab' && <VocabScreen />}
        {route.name === 'settings' && <SettingsScreen />}
        {route.name === 'teacher' && <TeacherScreen tab={route.tab} />}
        {route.name === 'notFound' && <NotFound />}
      </Suspense>
    </AppShell>
  )
}
