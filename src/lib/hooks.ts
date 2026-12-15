import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import type { ProviderProfile } from './types'

export function useProviders(): ProviderProfile[] {
  return (
    useLiveQuery(() => db.providers.orderBy('createdAt').toArray(), [], []) ?? []
  )
}
