import { useMemo, useState } from 'react'
import { BadgeDollarSign, CheckCircle2 } from 'lucide-react'
import type { Dataset, OverloadingLedgerEntry } from '../types'
import { Badge, Button, Modal } from '../components/ui'
import { DataTable } from '../components/DataTable'
import type { Column } from '../components/DataTable'
import { computeDepositLedger } from '../lib/depositLedger'
import { formatDateShort, kg, newId } from '../lib/helpers'

type Setter = (updater: (prev: Dataset) => Dataset) => void

const STATUS_TONE = {
  pending: 'warning',
  paid: 'success',
  deduct_from_next_deposit: 'info',
} as const

const STATUS_LABEL = {
  pending: 'Pending',
  paid: 'Paid',
  deduct_from_next_deposit: 'Deduct next deposit',
} as const

export function OverloadingModule({
  dataset,
  setDataset,
  notify,
}: {
  dataset: Dataset
  setDataset: Setter
  notify: (message: string, tone?: 'success' | 'error') => void
}) {
  const ledger = useMemo(
    () => computeDepositLedger(dataset.factoryTransactions, dataset.deliveries, dataset.overloadingSettlements),
    [dataset],
  )
  const [settle, setSettle] = useState<OverloadingLedgerEntry | null>(null)

  const outstanding = ledger.totals.outstandingOverloadingMt
  const pending = ledger.totals.pendingOverloadingMt

  const applySettlement = (type: 'paid' | 'deduct_from_next_deposit') => {
    if (!settle) return
    const factoryId = settle.factoryId
    const deliveryId = settle.deliveryId ?? null
    setDataset((prev) => {
      const existing = prev.overloadingSettlements ?? []
      // Replace any prior decision for this delivery/entry so re-settling is
      // idempotent. Key by the stable deliveryId when present.
      const filtered = existing.filter(
        (s) => s.overloadingEntryId !== settle.id && (!deliveryId || s.deliveryId !== deliveryId),
      )
      return {
        ...prev,
        overloadingSettlements: [
          ...filtered,
          {
            factoryId,
            overloadingEntryId: settle.id,
            ...(deliveryId ? { deliveryId } : {}),
            type,
            settlementDate: new Date().toISOString().slice(0, 10),
            referenceNo: newId('stl').slice(-8).toUpperCase(),
          },
        ],
      }
    })
    notify(type === 'paid' ? 'Overloading settled (paid)' : 'Marked to deduct from next deposit')
    setSettle(null)
  }

  const columns: Column<OverloadingLedgerEntry>[] = [
    { key: 'ref', header: 'Delivery Ref', sortValue: (e) => e.deliveryReference ?? '', render: (e) => <span className="font-mono text-xs text-accent">{e.deliveryReference ?? e.id}</span> },
    { key: 'date', header: 'Date', sortValue: (e) => e.date, render: (e) => formatDateShort(e.date) },
    { key: 'factory', header: 'Factory', sortValue: (e) => e.factory, render: (e) => e.factory },
    { key: 'qty', header: 'Overload (Kg)', align: 'right', sortValue: (e) => e.quantityMt, render: (e) => <span className="font-semibold tabular-nums text-warning">{kg(e.quantityMt)}</span> },
    { key: 'settled', header: 'Settled (Kg)', align: 'right', sortValue: (e) => e.settledQuantityMt, render: (e) => kg(e.settledQuantityMt) },
    { key: 'remain', header: 'Remaining', align: 'right', sortValue: (e) => e.remainingQuantityMt, render: (e) => <span className="tabular-nums">{kg(e.remainingQuantityMt)}</span> },
    { key: 'status', header: 'Status', render: (e) => <Badge tone={STATUS_TONE[e.status]} dot>{STATUS_LABEL[e.status]}</Badge> },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Total Overloading" value={ledger.totals.totalOverloadingMt} tone="text-warning" />
        <Stat label="Outstanding" value={outstanding} tone="text-danger" />
        <Stat label="Pending (unsettled)" value={pending} tone="text-warning" />
      </div>

      <DataTable
        columns={columns}
        rows={ledger.overloading}
        searchPlaceholder="Search overloading…"
        emptyTitle="No overloading"
        emptyMessage="Over-deliveries appear here automatically when deliveries exceed deposits."
        rowActions={(e) =>
          e.remainingQuantityMt > 0
            ? [
                { label: 'Settle (paid)', icon: <BadgeDollarSign className="h-4 w-4" />, onClick: () => setSettle(e) },
                { label: 'Deduct next deposit', icon: <CheckCircle2 className="h-4 w-4" />, onClick: () => setSettle(e) },
              ]
            : []
        }
      />

      <Modal
        open={!!settle}
        onClose={() => setSettle(null)}
        title="Settle Overloading"
        subtitle={settle ? `${settle.deliveryReference} · ${kg(settle.remainingQuantityMt)} remaining` : ''}
        width="max-w-md"
        footer={<Button variant="ghost" onClick={() => setSettle(null)}>Close</Button>}
      >
        <div className="flex flex-col gap-2">
          <Button variant="primary" onClick={() => applySettlement('paid')}>Mark as Paid (separate settlement)</Button>
          <Button variant="secondary" onClick={() => applySettlement('deduct_from_next_deposit')}>Deduct from next deposit</Button>
          <p className="mt-1 text-xs text-ink-faint">
            Paid settlements never affect deposit balances. Deduct-from-next is cleared by the next deposit.
          </p>
        </div>
      </Modal>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="card p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className={`mt-1 font-display text-xl font-bold tabular-nums ${tone}`}>{kg(value)}</p>
    </div>
  )
}