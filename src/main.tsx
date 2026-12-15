import '@fontsource/baloo-2/latin-400.css'
import '@fontsource/baloo-2/latin-500.css'
import '@fontsource/baloo-2/latin-600.css'
import '@fontsource/baloo-2/latin-700.css'
import '@fontsource/baloo-2/latin-800.css'
import './index.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { migrateBeamProviders } from './features/ai/beam'

registerSW({ immediate: true })

const container = document.getElementById('root')
if (!container) throw new Error('Root-Element #root fehlt in index.html.')

void migrateBeamProviders()
  .catch(() => undefined)
  .finally(() => {
    createRoot(container).render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  })
