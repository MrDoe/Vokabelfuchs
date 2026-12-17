import { WarningCircle } from '@phosphor-icons/react'
import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/** Last-resort recovery screen; local data is not touched when rendering fails. */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Vokabelfuchs konnte nicht gerendert werden.', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10">
        <div className="clay-card w-full max-w-lg space-y-4 p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
            <WarningCircle size={30} weight="fill" />
          </div>
          <h1 className="font-display text-2xl font-extrabold">Da ist etwas schiefgelaufen</h1>
          <p className="text-sm leading-relaxed text-ink-soft">
            Die Oberfläche konnte nicht angezeigt werden. Deine lokal gespeicherten Vokabeln und
            Antworten wurden dabei nicht gelöscht. Lade die Seite neu und versuche es noch einmal.
          </p>
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
            Neu laden
          </button>
        </div>
      </div>
    )
  }
}
