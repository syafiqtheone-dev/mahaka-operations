import { useMemo, useState } from 'react'
import { Eye, Pencil, Plus, Receipt, Trash2, Truck } from 'lucide-react'
import type { Dataset, PudTransaction, PudTruck } from '../types'
import { Badge, Button, ConfirmDialog, Drawer, Field, Input, Modal, Select, Textarea } from '../components/ui'
import { DataTable } from '../components/DataTable'
import type { Column } from '../components/DataTable'
import { summarizePud, pudTotalValue } from '../lib/pudEngine'
import { formatDateShort, formatIdr, kg, masterOptions, newId, todayISO } from '../lib/helpers'

type Setter = (updater: (prev: Dataset) => Dataset) => void

interface TruckForm {
  id: string
  plate: string
  quantityKg: string
}

const emptyTruck = (): TruckForm => ({ id: newId('ptrk'), plate: '', quantityKg: '' })

export function PudModule({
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
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<PudTransaction | null>(null)
  const [detail, setDetail] = useState<PudTransaction | null>(null)
  const [confirmDel, setConfirmDel] = useState<PudTransaction | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ factoryId: '', supplier: '', date: todayISO(), price: '', paymentStatus: 'pending' as 'pending' | 'paid', notes: '' })
  const [trucks, setTrucks] = useState<TruckForm[]>([emptyTruck()])

  const setTruck = (i: number, patch: Partial<TruckForm>) =>
    setTrucks((prev) => prev.map((t, idx) => (idx === i ? { ...t, ...patch } : t)))
  const addTruck = () => setTrucks((prev) => [...prev, emptyTruck()])
  const removeTruck = (i: number) => setTrucks((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== i) : prev))

  const totalQtyKg = trucks.reduce((sum, t) => sum + (Number(t.quantityKg) || 0), 0)
  const priceNum = Number(form.price) || 0
  const liveValue = pudTotalValue(totalQtyKg, priceNum)

  const rows = useMemo(
    () =>
      (dataset.pudTransactions ?? [])
        .filter((t) => (month ? t.date.slice(0, 7) === month : true))
        .sort((a, b) => (a.date < b.date ? 1 : -1)),
    [dataset.pudTransactions, month],
  )
  const summary = useMemo(() => summarizePud(rows, dataset.pudPayments ?? []), [rows, dataset.pudPayments])

  const openAdd = () => {
    setEditing(null)
    setForm({ factoryId: '', supplier: '', date: month ? `${month}-01` : todayISO(), price: '', paymentStatus: 'pending', notes: '' })
    setTrucks([emptyTruck()])
    setError('')
    setOpen(true)
  }
  const openEdit = (t: PudTransaction) => {
    setEditing(t)
    setForm({ factoryId: t.factoryId, supplier: t.supplier, date: t.date, price: String(t.priceIdrPerKg), paymentStatus: t.paymentStatus, notes: t.notes ?? '' })
    setTrucks(
      t.trucks && t.trucks.length
        ? t.trucks.map((tr) => ({ id: tr.id, plate: tr.plate, quantityKg: String(tr.quantityKg) }))
        : [{ id: newId('ptrk'), plate: '', quantityKg: String(t.quantityKg) }],
    )
    setError('')
    setOpen(true)
  }

  const save = () => {
    const price = Number(form.price)
    if (!form.factoryId) return setError('Factory is required.')
    if (!form.supplier.trim()) return setError('Supplier is required.')
    if (!Number.isFinite(price) || price < 0) return setError('Valid price is required.')
    for (let i = 0; i < trucks.length; i++) {
      if (!trucks[i].plate.trim()) return setError(`Truck ${i + 1}: plate is required.`)
      if (!(Number(trucks[i].quantityKg) > 0)) return setError(`Truck ${i + 1}: quantity must be greater than zero.`)
    }
    const q = trucks.reduce((sum, t) => sum + Number(t.quantityKg), 0)
    const truckRecords: PudTruck[] = trucks.map((t) => ({ id: t.id, plate: t.plate.trim().toUpperCase(), quantityKg: Number(t.quantityKg) }))
    const factory = opts.factories.find((f) => f.id === form.factoryId)
    const totalValueIdr = pudTotalValue(q, price)

    if (editing) {
      setDataset((prev) => ({
        ...prev,
        pudTransactions: (prev.pudTransactions ?? []).map((t) =>
          t.id === editing.id ? { ...t, factoryId: form.factoryId, factory: factory?.name ?? t.factory, supplier: form.supplier, date: form.date, quantityKg: q, trucks: truckRecords, priceIdrPerKg: price, totalValueIdr, paymentStatus: form.paymentStatus, notes: form.notes || null, updatedAt: new Date().toISOString() } : t,
        ),
      }))
      notify('PUD transaction updated')
    } else {
      const record: PudTransaction = {
        id: newId('pud'),
        referenceNo: `PUD-${form.date.replace(/-/g, '')}-${Math.floor(Math.random() * 900 + 100)}`,
        date: form.date,
        factoryId: form.factoryId,
        factory: factory?.name ?? 'Factory',
        supplier: form.supplier.trim(),
        priceIdrPerKg: price,
        quantityKg: q,
        trucks: truckRecords,
        totalValueIdr,
        paymentStatus: form.paymentStatus,
        notes: form.notes || null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: 'Local Operator',
        updatedAtBy: 'Local Operator',
      }
      setDataset((prev) => ({ ...prev, pudTransactions: [record, ...(prev.pudTransactions ?? [])] }))
      notify('PUD transaction recorded')
    }
    setOpen(false)
  }

  const remove = (t: PudTransaction) => {
    setDataset((prev) => ({ ...prev, pudTransactions: (prev.pudTransactions ?? []).filter((x) => x.id !== t.id) }))
    notify('PUD transaction deleted')
  }

  const columns: Column<PudTransaction>[] = [
    { key: 'ref', header: 'Reference', sortValue: (t) => t.referenceNo, render: (t) => <span className="font-mono text-xs text-accent">{t.referenceNo}</span> },
    { key: 'date', header: 'Date', sortValue: (t) => t.date, render: (t) => formatDateShort(t.date) },
    { key: 'factory', header: 'Factory', sortValue: (t) => t.factory, render: (t) => t.factory },
    { key: 'supplier', header: 'Supplier', sortValue: (t) => t.supplier, render: (t) => t.supplier },
    { key: 'trucks', header: 'Trucks', align: 'right', sortValue: (t) => t.trucks?.length ?? 1, render: (t) => <span className="tabular-nums">{t.trucks?.length ?? 1}</span> },
    { key: 'qty', header: 'Qty (Kg)', align: 'right', sortValue: (t) => t.quantityKg, render: (t) => <span className="tabular-nums">{kg(t.quantityKg / 1000)}</span> },
    { key: 'value', header: 'Value', align: 'right', sortValue: (t) => t.totalValueIdr, render: (t) => <span className="tabular-nums text-ink">{formatIdr(t.totalValueIdr)}</span> },
    { key: 'status', header: 'Payment', render: (t) => <Badge tone={t.paymentStatus === 'paid' ? 'success' : 'warning'} dot>{t.paymentStatus === 'paid' ? 'Paid' : 'Pending'}</Badge> },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <Stat label="Transactions" value={String(summary.count)} />
        <Stat label="Total Volume" value={kg(summary.totalQuantityKg / 1000)} />
        <Stat label="Total Value" value={formatIdr(summary.totalValueIdr)} />
        <Stat label="Outstanding" value={formatIdr(summary.outstandingIdr)} />
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-ink-muted"><Receipt className="h-4 w-4 text-accent" /> PUD is a separate ledger — never affects deposit balances.</div>
        <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openAdd}>New PUD</Button>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        searchPlaceholder="Search PUD…"
        rowActions={(t) => [
          { label: 'View', icon: <Eye className="h-4 w-4" />, onClick: () => setDetail(t) },
          { label: 'Edit', icon: <Pencil className="h-4 w-4" />, onClick: () => openEdit(t) },
          { label: 'Delete', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => setConfirmDel(t) },
        ]}
      />

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit PUD Transaction' : 'New PUD Transaction'} subtitle="Paid Upon Delivery — independent of factory deposits." width="max-w-xl"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" onClick={save}>{editing ? 'Save changes' : 'Record PUD'}</Button></>}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Factory" required>
            <Select value={form.factoryId} onChange={(e) => setForm({ ...form, factoryId: e.target.value })}>
              <option value="">Select factory…</option>
              {opts.factories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </Select>
          </Field>
          <Field label="Supplier" required>
            <Input value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} list="pud-suppliers" placeholder="Purchasing company" />
            <datalist id="pud-suppliers">{opts.suppliers.map((s) => <option key={s.id} value={s.name} />)}</datalist>
          </Field>
          <Field label="Date" required><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="Price (IDR/KG)" required><Input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></Field>
          <Field label="Payment status">
            <Select value={form.paymentStatus} onChange={(e) => setForm({ ...form, paymentStatus: e.target.value as 'pending' | 'paid' })}>
              <option value="pending">Pending</option>
              <option value="paid">Paid</option>
            </Select>
          </Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>

        {/* Truck entries */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted"><Truck className="h-4 w-4 text-accent" /> Truck Entries</span>
            <Button size="sm" variant="ghost" icon={<Plus className="h-3.5 w-3.5" />} onClick={addTruck}>Add Another Truck</Button>
          </div>
          <div className="space-y-2">
            {trucks.map((t, i) => (
              <div key={t.id} className="grid grid-cols-1 gap-2 rounded-xl border border-line/60 bg-base-soft/40 p-3 sm:grid-cols-[1fr_1fr_auto]">
                <Input value={t.plate} onChange={(e) => setTruck(i, { plate: e.target.value.toUpperCase() })} placeholder="Truck plate" className="h-9 font-mono" />
                <Input value={t.quantityKg} onChange={(e) => setTruck(i, { quantityKg: e.target.value })} placeholder="Qty (kg)" type="number" min="0" className="h-9" />
                {trucks.length > 1 && (
                  <button onClick={() => removeTruck(i)} className="focus-ring grid h-9 w-9 place-items-center rounded-lg text-danger hover:bg-danger/10" aria-label="Remove truck">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-col gap-1 rounded-xl border border-line/60 bg-surface-raised/60 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
            <span className="text-ink-muted">Total Trucks: <span className="font-semibold text-ink">{trucks.length}</span></span>
            <span className="text-ink-muted">Total Quantity: <span className="font-semibold tabular-nums text-ink">{kg(totalQtyKg / 1000)}</span></span>
            <span className="text-ink-muted">Procurement Value: <span className="font-semibold tabular-nums text-accent">{formatIdr(liveValue)}</span></span>
          </div>
        </div>
        {error && <p className="mt-3 text-sm font-medium text-danger">{error}</p>}
      </Modal>

      <Drawer open={!!detail} onClose={() => setDetail(null)} title="PUD Details" subtitle={detail?.referenceNo}>
        {detail && (
          <div className="grid grid-cols-2 gap-3">
            <Detail label="Factory" value={detail.factory} />
            <Detail label="Supplier" value={detail.supplier} />
            <Detail label="Date" value={formatDateShort(detail.date)} />
            <Detail label="Trucks" value={String(detail.trucks?.length ?? 1)} />
            <Detail label="Quantity" value={kg(detail.quantityKg / 1000)} />
            <Detail label="Price" value={formatIdr(detail.priceIdrPerKg)} />
            <Detail label="Total" value={formatIdr(detail.totalValueIdr)} />
            <Detail label="Payment" value={detail.paymentStatus} />
            <Detail label="Notes" value={detail.notes ?? '—'} />
            {detail.trucks && detail.trucks.length > 0 && (
              <div className="col-span-2 mt-1">
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Truck Entries</p>
                <div className="overflow-hidden rounded-xl border border-line/60">
                  {detail.trucks.map((tr, i) => (
                    <div key={tr.id} className="flex items-center justify-between border-b border-line/40 px-3 py-2 text-sm last:border-0">
                      <span className="text-ink-muted">{i + 1}. <span className="font-mono text-ink">{tr.plate}</span></span>
                      <span className="tabular-nums text-ink">{kg(tr.quantityKg / 1000)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <ConfirmDialog open={!!confirmDel} onClose={() => setConfirmDel(null)} onConfirm={() => confirmDel && remove(confirmDel)} title="Delete PUD transaction?" confirmLabel="Delete" />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-lg font-bold tabular-nums text-ink">{value}</p>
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