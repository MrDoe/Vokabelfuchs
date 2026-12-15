import { useEffect, useState } from 'react'

export const TEACHER_TABS = ['vokabeln', 'ai'] as const
export type TeacherTab = (typeof TEACHER_TABS)[number]

export type Route =
  | { name: 'vocab' }
  | { name: 'settings' }
  | { name: 'teacher'; tab: TeacherTab }
  | { name: 'notFound' }

export function parseRoute(hash: string): Route {
  const parts = hash
    .replace(/^#\/?/, '')
    .split('?')[0]
    .split('/')
    .filter(Boolean)
    .map(decodeURIComponent)

  if (parts.length === 0) return { name: 'vocab' }
  if (parts[0] === 'vokabeln') return { name: 'vocab' }
  if (parts[0] === 'einstellungen') return { name: 'settings' }
  if (parts[0] === 'lehrer') {
    const tab = (TEACHER_TABS as readonly string[]).includes(parts[1] ?? '')
      ? (parts[1] as TeacherTab)
      : 'vokabeln'
    return { name: 'teacher', tab }
  }
  return { name: 'notFound' }
}

export function routeToPath(route: Route): string {
  switch (route.name) {
    case 'vocab':
      return '/'
    case 'settings':
      return '/einstellungen'
    case 'teacher':
      return `/lehrer/${route.tab}`
    default:
      return '/'
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash))

  useEffect(() => {
    const onChange = () => {
      setRoute(parseRoute(window.location.hash))
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  return route
}
