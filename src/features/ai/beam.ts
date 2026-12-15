import { db } from '../../lib/db'
import type { ProviderProfile } from '../../lib/types'

/** Same-origin Beam endpoint served by Caddy (Pi) or the Vite proxy (dev). */
export function beamBaseURL(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/beam/v1`
}

/**
 * Older builds derived the Beam base URL from the app host plus port 8081.
 * On the Pi that points at the Pi itself, where no proxy listens. Rewrite such
 * rows to the same-origin `/beam/v1` path used by Caddy and the Vite dev proxy.
 */
export function migrateBeamProvider(
  profile: ProviderProfile,
  origin: string,
): ProviderProfile | null {
  if (profile.model !== 'beam-free') return null
  let url: URL
  try {
    url = new URL(profile.baseURL)
  } catch {
    return null
  }
  if (url.port !== '8081') return null
  const baseURL = beamBaseURL(origin)
  if (profile.baseURL === baseURL) return null
  return { ...profile, baseURL, updatedAt: Date.now() }
}

/** Persist the rewrite for all stored Beam providers (runs before render). */
export async function migrateBeamProviders(origin = window.location.origin): Promise<number> {
  const profiles = await db.providers.toArray()
  let changed = 0
  for (const profile of profiles) {
    const next = migrateBeamProvider(profile, origin)
    if (!next) continue
    await db.providers.put(next)
    changed += 1
  }
  return changed
}
