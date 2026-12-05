import { useMemo, useState } from 'react'
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Dataset, FactoryTransaction } from '../types'
import { Button, ConfirmDialog, Drawer, Field, Input, Modal, Select, Textarea } from '../components/ui'
import { DataTable } from '../components/DataTable'
import type { Column } from '../components/DataTable'
import { computeDepositLedger } from '../lib/depositLedger'
import { formatDateShort, formatIdr, kg, masterOptions, newId, todayISO } from '../lib/helpers'

type Setter = (updater: (prev: Dataset) => Dataset) => void

export function DepositsModule({
  dataset,
  setDataset,
  month,
  notify,
}: {
  dataset: Dataset
  setDataset: Setter
  month: string
  notify: (message: string, tone?: 'success' | 'error') => void
}) {
  const opts = useMemo(() => masterOptions(dataset), [dataset])
  const ledger = useMemo(
    () => computeDepositLedger(dataset.factoryTransactions, dataset.deliveries, dataset.overloadingSettlements),
    [dataset],
  )

  const [factoryFilter, setFactoryFilter] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<FactoryTransaction | null>(null)
  const [detail, setDetail] = useState<FactoryTransaction | null>(null)
  const [confirmDel, setConfirmDel] = useState<FactoryTransaction | null>(null)
  const [saving, setSaving] = useState(false)
  void setSaving
  const [error, setError] = useState('')
  const [form, setForm] = useState({ factoryId: '', date: todayISO(), quantityKg: '', price: '', notes: '' })

  const deposits = useMemo(
    () =>
      dataset.factoryTransactions
        .filter((t) => t.type === 'deposit')
        .filter((t) => (month ? t.date.slice(0, 7) === month : true))
        .filter((t) => (factoryFilter ? t.factoryId === factoryFilter : true))
        .sort((a, b) => (a.date < b.date ? 1 : -1)),
    [dataset.factoryTransactions, month, factoryFilter],
  )

  const balanceFor = (factoryId: string) =>
    ledger.factories.find((f) => f.factoryId === factoryId)?.availableBalanceMt ?? 0

  // Per-factory opening (carried-over) / closing for the selected month, from
  // the SAME unified balance engine — never a separate calculation.
  const monthBalanceFor = (factoryId: string) =>
    ledger.monthly.find((m) => m.factoryId === factoryId && m.month === month)

  const openAdd = () => {
    setEditing(null)
    setForm({ factoryId: factoryFilter || '', date: month ? `${month}-01` : todayISO(), quantityKg: '', price: '', notes: '' })
    setError('')
    setOpen(true)
  }

  const openEdit = (t: FactoryTransaction) => {
    setEditing(t)
    setForm({
      factoryId: t.factoryId,
      date: t.date,
      quantityKg: String(Math.round((t.quantityMt ?? 0) * 1000)),
      price: t.unitPriceIdrPerKg != null ? String(t.unitPriceIdrPerKg) : '',
      notes: t.notes ?? '',
    })
    setError('')
    setOpen(true)
  }

  const save = () => {
    const q = Number(form.quantityKg)
    const price = Number(form.price)
    if (!form.factoryId) return setError('Factory is required.')
    if (!Number.isFinite(q) || q <= 0) return setError('Quantity must be greater than zero.')
    if (!Number.isFinite(price) || price < 0) return setError('Valid unit price is required.')
    const quantityMt = q / 1000
    const subtotal = Math.round(q * price)
    const factory = opts.factories.find((f) => f.id === form.factoryId)

    if (editing) {
      setDataset((prev) => ({
        ...prev,
        factoryTransactions: prev.factoryTransactions.map((t) =>
          t.id === editing.id
            ? { ...t, factoryId: form.factoryId, factory: factory?.name ?? t.factory, date: form.date, quantityMt, unitPriceIdrPerKg: price, subtotalIdr: subtotal, notes: form.notes || null, updatedAt: new Date().toISOString() }
            : t,
        ),
      }))
      notify('Deposit updated')
    } else {
      const record: FactoryTransaction = {
        id: newId('dep'),
        referenceNo: `DEP-${form.date.replace(/-/g, '')}-${Math.floor(Math.random() * 900 + 100)}`,
        date: form.date,
        factoryId: form.factoryId,
        factory: factory?.name ?? 'Factory',
        type: 'deposit',
        quantityMt,
        unitPriceIdrPerKg: price,
        ppnRate: 0,
        subtotalIdr: subtotal,
        ppnAmountIdr: 0,
        totalAmountIdr: subtotal,
        deliveryId: null,
        notes: form.notes || null,
        createdBy: 'Local Operator',
        createdAt: new Date().toISOString(),
      }
      setDataset((prev) => ({ ...prev, factoryTransactions: [record, ...prev.factoryTransactions] }))
      notify('Deposit recorded')
    }
    setOpen(false)
  }

  const remove = (t: FactoryTransaction) => {
    setDataset((prev) => ({ ...prev, factoryTransactions: prev.factoryTransactions.filter((x) => x.id !== t.id) }))
    notify('Deposit deleted')
  }

  const columns: Column<FactoryTransaction>[] = [
    { key: 'ref', header: 'Reference', sortValue: (t) => t.referenceNo, render: (t) => <span className="font-mono text-xs text-accent">{t.referenceNo}</span> },
    { key: 'date', header: 'Date', sortValue: (t) => t.date, render: (t) => formatDateShort(t.date) },
    { key: 'factory', header: 'Factory', sortValue: (t) => t.factory, render: (t) => t.factory },
    { key: 'qty', header: 'Qty (Kg)', align: 'right', sortValue: (t) => t.quantityMt, render: (t) => <span className="font-semibold tabular-nums">{kg(t.quantityMt)}</span> },
    { key: 'price', header: 'Price/Kg', align: 'right', sortValue: (t) => t.unitPriceIdrPerKg ?? 0, render: (t) => formatIdr(t.unitPriceIdrPerKg) },
    { key: 'total', header: 'Total', align: 'right', sortValue: (t) => t.totalAmountIdr ?? 0, render: (t) => <span className="tabular-nums text-ink">{formatIdr(t.totalAmountIdr)}</span> },
    { key: 'bal', header: 'Balance (Kg)', align: 'right', render: (t) => <span className="tabular-nums text-success">{kg(balanceFor(t.factoryId))}</span> },
  ]

  return (
    <div className="space-y-4">
      {/* Factory balance cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {ledger.factories.map((f) => {
          const mb = monthBalanceFor(f.factoryId)
          const opening = mb?.openingMt ?? 0
          const monthDeposits = mb?.depositsMt ?? 0
          return (
            <div key={f.factoryId} className="card p-4">
              <p className="truncate text-sm font-semibold text-ink">{f.factory}</p>
              <p className="mt-1 font-display text-xl font-bold tabular-nums text-success">{kg(f.availableBalanceMt)}</p>
              {month ? (
                <p className="mt-0.5 text-xs text-ink-faint">
                  Opening {kg(opening)} · +{kg(monthDeposits)} new · Delivered {kg(f.deliveriesMt)}
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-ink-faint">Deposited {kg(f.grossDepositsMt)} · Delivered {kg(f.deliveriesMt)}</p>
              )}
            </div>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select value={factoryFilter} onChange={(e) => setFactoryFilter(e.target.value)} className="h-9 w-[200px] text-xs">
          <option value="">All factories</option>
          {opts.factories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </Select>
        <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openAdd}>New Deposit</Button>
      </div>

      <DataTable
        columns={columns}
        rows={deposits}
        searchPlaceholder="Search deposits…"
        rowActions={(t) => [
          { label: 'View', icon: <Eye className="h-4 w-4" />, onClick: () => setDetail(t) },
          { label: 'Edit', icon: <Pencil className="h-4 w-4" />, onClick: () => openEdit(t) },
          { label: 'Delete', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => setConfirmDel(t) },
        ]}
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit Deposit' : 'New Factory Deposit'}
        subtitle="Deposits fund deliveries; balances are recalculated automatically."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={save}>{editing ? 'Save changes' : 'Record deposit'}</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Factory" required>
            <Select value={form.factoryId} onChange={(e) => setForm({ ...form, factoryId: e.target.value })}>
              <option value="">Select factory…</option>
              {opts.factories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </Select>
          </Field>
          <Field label="Date" required>
            <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
          <Field label="Quantity (KG)" required>
            <Input type="number" min="0" value={form.quantityKg} onChange={(e) => setForm({ ...form, quantityKg: e.target.value })} placeholder="e.g. 100000" />
          </Field>
          <Field label="Unit price (IDR/KG)" required>
            <Input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="e.g. 1250" />
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional notes" />
          </Field>
        </div>
        {error && <p className="mt-3 text-sm font-medium text-danger">{error}</p>}
      </Modal>

      <Drawer open={!!detail} onClose={() => setDetail(null)} title="Deposit Details" subtitle={detail?.referenceNo}>
        {detail && (
          <div className="grid grid-cols-2 gap-3">
            <Detail label="Factory" value={detail.factory} />
            <Detail label="Date" value={formatDateShort(detail.date)} />
            <Detail label="Quantity" value={kg(detail.quantityMt)} />
            <Detail label="Unit price" value={formatIdr(detail.unitPriceIdrPerKg)} />
            <Detail label="Total" value={formatIdr(detail.totalAmountIdr)} />
            <Detail label="Notes" value={detail.notes ?? '—'} />
          </div>
        )}
      </Drawer>

      <ConfirmDialog open={!!confirmDel} onClose={() => setConfirmDel(null)} onConfirm={() => confirmDel && remove(confirmDel)} title="Delete deposit?" message="Balances will be recalculated." confirmLabel="Delete" />
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line/60 bg-base-soft/50 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-0.5 break-words text-sm text-ink">{value}</p>
    </div>
  )
}