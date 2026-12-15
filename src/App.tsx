import { Compass } from '@phosphor-icons/react'
import { useLayoutEffect } from 'react'
import { AppShell } from './components/AppShell'
import { EmptyState } from './components/ui'
import { useSettings } from './features/settings/store'
import { useRoute } from './lib/router'
import { SettingsScreen } from './screens/SettingsScreen'
import { VocabScreen } from './screens/VocabScreen'
import { TeacherScreen } from './screens/teacher/TeacherScreen'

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

export function App() {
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
      {route.name === 'vocab' && <VocabScreen />}
      {route.name === 'settings' && <SettingsScreen />}
      {route.name === 'teacher' && <TeacherScreen tab={route.tab} />}
      {route.name === 'notFound' && <NotFound />}
    </AppShell>
  )
}
