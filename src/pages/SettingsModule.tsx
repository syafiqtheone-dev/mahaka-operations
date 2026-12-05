import { useState } from 'react'
import { Building2, Database, RotateCcw, Save, Trash2 } from 'lucide-react'
import type { Dataset } from '../types'
import { Button, Card, CardHeader, ConfirmDialog, Field, Input } from '../components/ui'

type Setter = (updater: (prev: Dataset) => Dataset) => void

export function SettingsModule({
  dataset,
  setDataset,
  notify,
  resetToSnapshot,
  clearAllData,
}: {
  dataset: Dataset
  setDataset: Setter
  notify: (message: string, tone?: 'success' | 'error') => void
  resetToSnapshot: () => void
  clearAllData: () => void
}) {
  const [companyName, setCompanyName] = useState(dataset.settings.companyName)
  // Stored as MT; displayed/edited as KG.
  const [target, setTarget] = useState(String(Math.round(dataset.settings.monthlyTargetMt * 1000)))
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [error, setError] = useState('')

  const save = () => {
    const t = Number(target) / 1000
    if (!companyName.trim()) return setError('Company name is required.')
    if (!Number.isFinite(t) || t < 0) return setError('Monthly target must be a non-negative number.')
    setDataset((prev) => ({
      ...prev,
      settings: { ...prev.settings, companyName: companyName.trim(), monthlyTargetMt: t },
    }))
    setError('')
    notify('Settings saved')
  }

  const counts = [
    { label: 'Deliveries', value: dataset.deliveries.length },
    { label: 'Deposits', value: dataset.factoryTransactions.filter((t) => t.type === 'deposit').length },
    { label: 'Containers', value: (dataset.containers ?? []).length },
    { label: 'PUD', value: (dataset.pudTransactions ?? []).length },
  ]

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Card>
        <CardHeader title="Workspace" subtitle="Company identity used across reports and exports." action={<Building2 className="h-5 w-5 text-accent" />} />
        <div className="space-y-4 p-5">
          <Field label="Company name" required>
            <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
          </Field>
          <Field label="Monthly target (Kg)" required hint="Used for target-achievement KPIs. Stored as MT internally (÷1000).">
            <Input type="number" min="0" value={target} onChange={(e) => setTarget(e.target.value)} />
          </Field>
          {error && <p className="text-sm font-medium text-danger">{error}</p>}
          <div className="flex justify-end">
            <Button variant="primary" icon={<Save className="h-4 w-4" />} onClick={save}>Save changes</Button>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Data" subtitle="Local-first storage with optional cloud sync." action={<Database className="h-5 w-5 text-accent" />} />
        <div className="p-5">
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {counts.map((c) => (
              <div key={c.label} className="rounded-xl border border-line/60 bg-base-soft/50 p-3 text-center">
                <p className="font-display text-lg font-bold tabular-nums text-ink">{c.value}</p>
                <p className="text-[11px] uppercase tracking-wide text-ink-muted">{c.label}</p>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between rounded-xl border border-danger/25 bg-danger-soft/50 p-4">
            <div>
              <p className="text-sm font-semibold text-ink">Reset to sample dataset</p>
              <p className="text-xs text-ink-muted">Clears local changes and restores the original snapshot (includes sample records such as the WNL deposit).</p>
            </div>
            <Button variant="danger" size="sm" icon={<RotateCcw className="h-4 w-4" />} onClick={() => setConfirmReset(true)}>Reset</Button>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl border border-danger/40 bg-danger-soft/60 p-4">
            <div>
              <p className="text-sm font-semibold text-ink">Clear all data</p>
              <p className="text-xs text-ink-muted">Removes ALL deliveries, deposits, containers, overloading and PUD records. Keeps master data and settings. Start from a completely empty workspace.</p>
            </div>
            <Button variant="danger" size="sm" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirmClear(true)}>Clear all</Button>
          </div>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => { resetToSnapshot(); notify('Dataset reset to snapshot') }}
        title="Reset dataset?"
        message="All local edits, deposits, containers and PUD records will be replaced by the original snapshot. This cannot be undone."
        confirmLabel="Reset"
      />

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={() => { clearAllData(); notify('All data cleared') }}
        title="Clear ALL data?"
        message="This permanently removes every delivery, deposit, container, overloading and PUD record — including the sample WNL deposit. Master data and settings are kept. This cannot be undone."
        confirmLabel="Clear all"
      />
    </div>
  )
}