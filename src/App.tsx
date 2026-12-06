import { useCallback, useMemo, useState, useEffect, lazy, Suspense } from 'react'
import { CalendarDays, CheckCircle2, LogIn, LogOut, Menu, Shield, XCircle } from 'lucide-react'
import { useDataset } from './hooks/useDataset'
import { Sidebar } from './components/Sidebar'
import type { Page } from './components/Sidebar'
import { Select } from './components/ui'
import { DeliveryModule } from './pages/DeliveryModule'
import { ContainerModule } from './pages/ContainerModule'
import { DepositsModule } from './pages/DepositsModule'
import { OverloadingModule } from './pages/OverloadingModule'
import { PudModule } from './pages/PudModule'
import { MasterDataModule } from './pages/MasterDataModule'
import { SettingsModule } from './pages/SettingsModule'

// Lazy-load the analytics/reporting bundle (exceljs + jspdf are heavy and only
// needed on the Reports page) to keep the initial load lean.
const AnalyticsModule = lazy(() =>
  import('./pages/AnalyticsModule').then((m) => ({ default: m.AnalyticsModule })),
)

// The dashboard pulls in Recharts; lazy-load it so the charting library is not
// part of the initial app chunk.
const ExecutiveDashboard = lazy(() =>
  import('./pages/ExecutiveDashboard').then((m) => ({ default: m.ExecutiveDashboard })),
)
import { collectMonths } from './lib/helpers'
import { currentMonth, monthLabel } from './lib/format'
import { onAuthChange, signOut } from './lib/auth'
import { isSupabaseConfigured } from './lib/supabaseClient'
import { SignInDialog } from './components/SignInDialog'
import type { Session } from '@supabase/supabase-js'

const PAGE_META: Record<Page, { title: string; subtitle: string }> = {
  executive: { title: 'Executive Dashboard', subtitle: 'Real-time operational overview' },
  delivery: { title: 'Truck Deliveries', subtitle: 'Delivery records & reference codes' },
  containers: { title: 'Container Management', subtitle: 'Shipment tracking & status' },
  deposits: { title: 'Factory Deposits', subtitle: 'Deposit ledger & balances' },
  overloading: { title: 'Overloading', subtitle: 'Over-delivery settlement' },
  pud: { title: 'PUD Procurement', subtitle: 'Paid Upon Delivery transactions' },
  analytics: { title: 'Analytics & Reports', subtitle: 'Performance & exports' },
  master: { title: 'Master Data', subtitle: 'Centralized reference data' },
  settings: { title: 'Settings', subtitle: 'Workspace configuration' },
}

interface Toast {
  id: number
  message: string
  tone: 'success' | 'error'
}

function ModuleLoading() {
  return (
    <div className="flex h-64 items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
    </div>
  )
}

export function App() {
  // Auth: a signed-in user is an editor; otherwise the app is read-only preview.
  // When cloud is not configured (local-only), treat the operator as editor.
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured)
  const [signInOpen, setSignInOpen] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured) return
    const unsub = onAuthChange((s) => {
      setSession(s)
      setAuthReady(true)
    })
    return unsub
  }, [])

  const canEdit = !isSupabaseConfigured || !!session

  const { dataset, setDataset, storageError, cloudState, resetToSnapshot, clearAllData } = useDataset(canEdit)
  const [page, setPage] = useState<Page>('executive')
  const [month, setMonth] = useState<string>(currentMonth())
  const [mobileNav, setMobileNav] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, message, tone }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3200)
  }, [])

  const months = useMemo(() => {
    const list = collectMonths(dataset)
    return list.length ? list : [currentMonth()]
  }, [dataset])

  const meta = PAGE_META[page]
  const navigate = (next: Page) => {
    setPage(next)
    setMobileNav(false)
  }

  const moduleProps = { dataset, setDataset, month, notify }

  return (
    <div className="app-canvas min-h-screen">
      <div className="hidden lg:block">
        <Sidebar page={page} onNavigate={navigate} />
      </div>

      {mobileNav && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <div className="absolute inset-0 bg-base/70 backdrop-blur-sm" onClick={() => setMobileNav(false)} />
          <div className="absolute inset-y-0 left-0 animate-slide-up">
            <Sidebar page={page} onNavigate={navigate} />
          </div>
        </div>
      )}

      <main className="lg:pl-[264px]">
        <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-line/60 bg-base/80 px-4 backdrop-blur sm:px-6">
          <button
            onClick={() => setMobileNav(true)}
            className="focus-ring rounded-lg p-2 text-ink-muted hover:text-ink lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-base font-bold tracking-tight text-ink sm:text-lg">{meta.title}</h1>
            <p className="hidden truncate text-xs text-ink-muted sm:block">{meta.subtitle}</p>
          </div>

          <div className="flex items-center gap-2">
            {!canEdit && authReady ? (
              <span className="hidden items-center gap-1.5 rounded-full border border-violet/25 bg-violet-soft px-2.5 py-1 text-[11px] font-semibold text-violet sm:inline-flex">
                <Shield className="h-3 w-3" /> Preview
              </span>
            ) : null}
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${
                cloudState === 'synced'
                  ? 'border-success/25 bg-success-soft text-success'
                  : cloudState === 'error'
                    ? 'border-danger/25 bg-danger-soft text-danger'
                    : 'border-line/70 bg-surface text-ink-muted'
              }`}
              title={cloudState === 'synced' ? 'Saved to cloud' : cloudState === 'error' ? 'Cloud sync failed — stored locally' : 'Local mode / syncing'}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {cloudState === 'synced' ? 'Synced' : cloudState === 'syncing' ? 'Syncing' : cloudState === 'error' ? 'Local' : 'Local'}
            </span>
            {isSupabaseConfigured && authReady ? (
              canEdit ? (
                <button
                  onClick={async () => { await signOut(); notify('Signed out — preview mode') }}
                  className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-line/70 bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
                  title={session?.user.email ?? 'Sign out'}
                >
                  <LogOut className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Sign out</span>
                </button>
              ) : (
                <button
                  onClick={() => setSignInOpen(true)}
                  className="focus-ring inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-base transition-colors hover:bg-accent-soft"
                >
                  <LogIn className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Sign in to edit</span>
                </button>
              )
            ) : null}
            <CalendarDays className="hidden h-4 w-4 text-ink-faint sm:block" />
            <Select value={month} onChange={(e) => setMonth(e.target.value)} className="h-9 w-[150px] text-xs">
              {months.map((m) => (
                <option key={m} value={m}>{monthLabel(m)}</option>
              ))}
            </Select>
          </div>
        </header>

        {storageError && (
          <div className="mx-4 mt-4 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning sm:mx-6">
            {storageError}
          </div>
        )}

        <div className="p-4 sm:p-6">
          {page === 'executive' && (
            <Suspense fallback={<ModuleLoading />}>
              <ExecutiveDashboard dataset={dataset} month={month} />
            </Suspense>
          )}
          {page === 'delivery' && <DeliveryModule {...moduleProps} />}
          {page === 'containers' && <ContainerModule {...moduleProps} />}
          {page === 'deposits' && <DepositsModule {...moduleProps} />}
          {page === 'overloading' && <OverloadingModule {...moduleProps} />}
          {page === 'pud' && <PudModule {...moduleProps} />}
          {page === 'master' && <MasterDataModule {...moduleProps} />}
          {page === 'analytics' && (
            <Suspense fallback={<ModuleLoading />}>
              <AnalyticsModule dataset={dataset} month={month} notify={notify} />
            </Suspense>
          )}
          {page === 'settings' && <SettingsModule dataset={dataset} setDataset={setDataset} notify={notify} resetToSnapshot={resetToSnapshot} clearAllData={clearAllData} />}
        </div>
      </main>

      {/* Toasts */}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[90] flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex animate-slide-up items-center gap-2 rounded-xl border px-4 py-3 text-sm shadow-pop backdrop-blur ${
              t.tone === 'success'
                ? 'border-success/30 bg-surface-raised/95 text-ink'
                : 'border-danger/30 bg-surface-raised/95 text-ink'
            }`}
          >
            {t.tone === 'success' ? <CheckCircle2 className="h-4 w-4 text-success" /> : <XCircle className="h-4 w-4 text-danger" />}
            {t.message}
          </div>
        ))}
      </div>

      <SignInDialog
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        onSuccess={(m) => notify(m)}
      />
    </div>
  )
}