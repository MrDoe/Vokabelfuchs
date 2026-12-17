import { db } from '../../lib/db'
import type { ProviderProfile } from '../../lib/types'

/** Same-origin general OpenCode endpoint served by Vite or a reverse proxy. */
export function opencodeBaseURL(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/opencode/v1`
}

function isOpenCodeURL(profile: ProviderProfile): boolean {
  try {
    const path = new URL(profile.baseURL).pathname.replace(/\/+$/, '')
    return path.endsWith('/opencode/v1') || path.includes('/inference/')
  } catch {
    return false
  }
}

/**
 * Migrate the retired Beam preset to the general OpenCode proxy. Old
 * `/beam/v1` URLs are rewritten on their existing origin, and the obsolete
 * `beam-free` model is replaced with a current free model. OpenCode endpoints
 * also get the optional System One capability unless the user opted out.
 */
export function migrateOpenCodeProvider(
  profile: ProviderProfile,
  origin: string,
): ProviderProfile | null {
  let url: URL
  try {
    url = new URL(profile.baseURL)
  } catch {
    return null
  }

  let next = profile
  let changed = false
  const path = url.pathname.replace(/\/+$/, '')

  if (path.endsWith('/beam/v1')) {
    const migrated = new URL(url.toString())
    migrated.pathname = `${path.slice(0, -'/beam/v1'.length)}/opencode/v1`
    migrated.search = ''
    migrated.hash = ''
    next = { ...next, baseURL: migrated.toString().replace(/\/+$/, '') }
    changed = true
  }

  if (profile.model === 'beam-free') {
    next = { ...next, model: 'hy4-flash-free' }
    if (url.port === '8081') next = { ...next, baseURL: opencodeBaseURL(origin) }
    changed = true
  }

  if (profile.name === 'OpenCode Go – Beam' || profile.name === 'OpenCode Go (Beam)') {
    next = { ...next, name: 'OpenCode' }
    changed = true
  }

  if (isOpenCodeURL(next) && next.decisionEnabled === undefined) {
    next = { ...next, decisionEnabled: true }
    changed = true
  }

  if (!changed) return null
  return { ...next, updatedAt: Date.now() }
}

/** Persist migrations for stored OpenCode profiles (runs before render). */
export async function migrateOpenCodeProviders(origin = window.location.origin): Promise<number> {
  const profiles = await db.providers.toArray()
  let changed = 0
  for (const profile of profiles) {
    const next = migrateOpenCodeProvider(profile, origin)
    if (!next) continue
    await db.providers.put(next)
    changed += 1
  }
  return changed
}
