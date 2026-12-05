import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import './index.css'
import { App } from './App'
import { buildDemoDeliveries } from './lib/demoSeed'
import { currentMonth } from './lib/format'

// Dev-only: expose a seeder so the dashboard can be previewed with sample data.
// Usage in the browser console: window.__seedDemo()
;(window as unknown as { __seedDemo?: () => void }).__seedDemo = () => {
  const key = 'bbm-ops-pro-dataset-v1'
  const raw = localStorage.getItem(key)
  const dataset = raw ? JSON.parse(raw) : {}
  const month = currentMonth()
  const demo = buildDemoDeliveries(dataset, month)
  dataset.deliveries = [...(dataset.deliveries ?? []), ...demo]
  localStorage.setItem(key, JSON.stringify(dataset))
  location.reload()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)