import { useMemo, useState } from 'react'
import { Copy, Eye, History, Pencil, Plus, Trash2, Truck } from 'lucide-react'
import type { Dataset, Delivery, DeliveryTruck } from '../types'
import { Badge, Button, ConfirmDialog, Drawer, Field, Input, Modal, Select, Textarea } from '../components/ui'
import { DataTable } from '../components/DataTable'
import type { Column } from '../components/DataTable'
import { allocateDeliveryReference, getDeliveryCode, rebuildDeliveryCode } from '../lib/referenceCode'
import { getDeliveryQuantity } from '../lib/deliveryQuantity'
import { formatDateShort, kg, masterOptions, newId, todayISO } from '../lib/helpers'

type Setter = (updater: (prev: Dataset) => Dataset) => void

interface TruckForm {
  id: string
  plate: string
  quantityKg: string
}

interface DeliveryForm {
  commodityCode: string
  factoryId: string
  buyerId: string
  supplier: string
  originId: string
  date: string
  notes: string
  trucks: TruckForm[]
}

const emptyTruck = (): TruckForm => ({ id: newId('trk'), plate: '', quantityKg: '' })

const EMPTY_FORM = (): DeliveryForm => ({
  commodityCode: 'PKS',
  factoryId: '',
  buyerId: '',
  supplier: '',
  originId: '',
  date: todayISO(),
  notes: '',
  trucks: [emptyTruck()],
})

export function DeliveryModule({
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
  const [form, setForm] = useState<DeliveryForm>(EMPTY_FORM)
  const [editing, setEditing] = useState<Delivery | null>(null)
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<Delivery | null>(null)
  const [confirmDel, setConfirmDel] = useState<Delivery | null>(null)
  const [historyOf, setHistoryOf] = useState<Delivery | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const monthRows = useMemo(
    () => dataset.deliveries.filter((d) => (month ? d.month === month : true)),
    [dataset.deliveries, month],
  )

  // Combined quantity (KG) across all truck entries — the parent total.
  const totalKg = useMemo(
    () => form.trucks.reduce((sum, t) => sum + (Number(t.quantityKg) || 0), 0),
    [form.trucks],
  )

  const openAdd = () => {
    setEditing(null)
    setForm({ ...EMPTY_FORM(), date: month ? `${month}-01` : todayISO() })
    setError('')
    setOpen(true)
  }

  const openEdit = (d: Delivery) => {
    setEditing(d)
    const trucks: TruckForm[] =
      d.trucks && d.trucks.length
        ? d.trucks.map((t) => ({ id: t.id, plate: t.plate, quantityKg: String(t.quantityKg) }))
        : [{ id: newId('trk'), plate: d.truckPlate, quantityKg: String(d.quantityKg) }]
    setForm({
      commodityCode: d.commodityCode ?? 'PKS',
      factoryId: d.factoryId,
      buyerId: d.buyerId,
      supplier: d.supplier,
      originId: d.originId,
      date: d.date,
      notes: d.notes ?? '',
      trucks,
    })
    setError('')
    setOpen(true)
  }

  const updateTruck = (id: string, patch: Partial<TruckForm>) =>
    setForm((f) => ({ ...f, trucks: f.trucks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }))
  const addTruck = () => setForm((f) => ({ ...f, trucks: [...f.trucks, emptyTruck()] }))
  const removeTruck = (id: string) =>
    setForm((f) => ({ ...f, trucks: f.trucks.length > 1 ? f.trucks.filter((t) => t.id !== id) : f.trucks }))

  const validate = (): string => {
    if (!form.factoryId) return 'Factory is required.'
    if (!form.buyerId) return 'Buyer is required.'
    if (!form.date) return 'Date is required.'
    if (!form.trucks.length) return 'At least one truck entry is required.'
    for (let i = 0; i < form.trucks.length; i += 1) {
      const t = form.trucks[i]
      if (!t.plate.trim()) return `Truck ${i + 1}: plate number is required.`
      const q = Number(t.quantityKg)
      if (!Number.isFinite(q) || q <= 0) return `Truck ${i + 1}: quantity must be greater than zero.`
    }
    return ''
  }

  const save = async () => {
    const v = validate()
    if (v) {
      setError(v)
      return
    }
    setSaving(true)
    try {
      const factory = opts.factories.find((f) => f.id === form.factoryId)
      const buyer = opts.buyers.find((b) => b.id === form.buyerId)
      const origin = opts.origins.find((o) => o.id === form.originId)

      // Combined total across trucks. Stored in MT (engine source of truth).
      const totalKgValue = form.trucks.reduce((sum, t) => sum + Number(t.quantityKg), 0)
      const quantityMt = totalKgValue / 1000
      const trucks: DeliveryTruck[] = form.trucks.map((t) => ({
        id: t.id,
        plate: t.plate.trim().toUpperCase(),
        quantityKg: Number(t.quantityKg),
      }))
      // Primary plate = first truck (kept for legacy single-truck readers).
      const primaryPlate = trucks[0]?.plate ?? ''

      if (editing) {
        setDataset((prev) => {
          const editHistory = [...(prev.editHistory ?? [])]
          const before = prev.deliveries.find((d) => d.id === editing.id)
          if (before) {
            const referenceCode = getDeliveryCode(before)
            const push = (field: string, previousValue: string, newValue: string) => {
              if (previousValue !== newValue) {
                editHistory.push({
                  id: newId('edit'),
                  deliveryId: before.id,
                  referenceCode,
                  field,
                  previousValue,
                  newValue,
                  editedBy: 'Local Operator',
                  editedAt: new Date().toISOString(),
                  reason: null,
                })
              }
            }
            push('factoryId', before.factoryId, form.factoryId)
            push('buyerId', before.buyerId, form.buyerId)
            push('date', before.date, form.date)
            push('quantityKg', String(before.quantityKg), String(totalKgValue))
            push('trucks', String(before.trucks?.length ?? 1), String(trucks.length))
          }
          return {
            ...prev,
            editHistory,
            deliveries: prev.deliveries.map((d) => {
              if (d.id !== editing.id) return d
              // Rebuild the reference code from the new parts, PRESERVING the
              // permanently-assigned sequence. Truck/plate changes don't touch it.
              const nextCode = rebuildDeliveryCode({
                sequenceNumber: d.sequenceNumber ?? 1,
                factoryCode: factory?.name ?? factory?.code,
                buyerCode: buyer?.code,
                buyer: buyer?.name,
                originCode: origin?.code ?? d.originCode,
                date: form.date,
              })
              return {
                ...d,
                factoryId: form.factoryId,
                factory: factory?.name ?? d.factory,
                buyerId: form.buyerId,
                buyer: buyer?.name ?? d.buyer,
                buyerCode: buyer?.code ?? d.buyerCode,
                supplier: form.supplier,
                originId: form.originId,
                originCode: origin?.code ?? d.originCode,
                origin: origin?.name ?? d.origin,
                truckPlate: primaryPlate,
                vehicleCode: null,
                date: form.date,
                month: form.date.slice(0, 7),
                year: Number(form.date.slice(0, 4)),
                quantityKg: totalKgValue,
                quantityMt,
                notes: form.notes || null,
                trucks,
                deliveryCode: nextCode,
                referenceNo: nextCode,
                updatedAt: new Date().toISOString(),
              }
            }),
          }
        })
        notify('Delivery updated')
      } else {
        // One parent delivery, one reference code, one deposit deduction.
        const alloc = await allocateDeliveryReference(dataset, {
          factoryCode: factory?.name ?? factory?.code ?? 'FAC',
          buyerCode: buyer?.code ?? 'BUY',
          originCode: origin?.code ?? 'ORG',
          date: form.date,
        })
        const record: Delivery = {
          id: newId('dlv'),
          referenceNo: alloc.code,
          deliveryCode: alloc.code,
          sequenceNumber: alloc.sequence,
          commodityCode: form.commodityCode || 'PKS',
          date: form.date,
          year: Number(form.date.slice(0, 4)),
          month: form.date.slice(0, 7),
          week: 1,
          weekOfMonth: Math.ceil(Number(form.date.slice(8, 10)) / 7),
          factoryId: form.factoryId,
          factory: factory?.name ?? 'Factory',
          buyerId: form.buyerId,
          buyer: buyer?.name ?? 'Buyer',
          buyerCode: buyer?.code,
          supplierId: '',
          supplier: form.supplier,
          originId: form.originId,
          originCode: origin?.code ?? 'ORG',
          origin: origin?.name ?? 'Origin',
          destination: '',
          truckPlate: primaryPlate,
          vehicleCode: null,
          quantityMt,
          quantityKg: totalKgValue,
          orderedQtyMt: null,
          dispatchedQtyMt: null,
          receivedQtyMt: null,
          acceptedQtyMt: null,
          status: 'delivered',
          purchasePriceIdrPerMt: null,
          salesPriceIdrPerMt: null,
          truckingCostIdr: null,
          operationalCostIdr: null,
          notes: form.notes || null,
          source: 'manual',
          createdAt: new Date().toISOString(),
          updatedAt: null,
          trucks,
        }
        setDataset((prev) => ({ ...prev, deliveries: [record, ...prev.deliveries] }))
        notify(`Delivery recorded · ${alloc.code} · ${trucks.length} truck(s)`)
      }
      setOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save delivery')
    } finally {
      setSaving(false)
    }
  }

  const remove = (d: Delivery) => {
    setDataset((prev) => ({ ...prev, deliveries: prev.deliveries.filter((x) => x.id !== d.id) }))
    notify('Delivery deleted')
  }

  const copyRef = async (d: Delivery) => {
    try {
      await navigator.clipboard.writeText(getDeliveryCode(d))
      notify('Reference code copied')
    } catch {
      notify('Copy failed', 'error')
    }
  }

  const columns: Column<Delivery>[] = [
    {
      key: 'ref',
      header: 'Reference',
      sortValue: (d) => getDeliveryCode(d),
      render: (d) => (
        <button
          onClick={() => copyRef(d)}
          className="focus-ring group inline-flex items-center gap-1.5 rounded font-mono text-xs font-semibold text-accent hover:text-accent-soft"
          title="Copy reference code"
        >
          {getDeliveryCode(d)}
          <Copy className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
        </button>
      ),
    },
    { key: 'date', header: 'Date', sortValue: (d) => d.date, render: (d) => formatDateShort(d.date) },
    { key: 'factory', header: 'Factory', sortValue: (d) => d.factory, render: (d) => d.factory },
    { key: 'buyer', header: 'Buyer', sortValue: (d) => d.buyer, render: (d) => <span className="line-clamp-1">{d.buyer}</span> },
    {
      key: 'trucks',
      header: 'Trucks',
      align: 'center',
      sortValue: (d) => (d.trucks?.length ?? 1),
      render: (d) => <Badge tone="neutral">{d.trucks?.length ?? 1}</Badge>,
    },
    {
      key: 'qty',
      header: 'Total (Kg)',
      align: 'right',
      sortValue: (d) => getDeliveryQuantity(d),
      render: (d) => <span className="font-semibold tabular-nums text-ink">{kg(getDeliveryQuantity(d))}</span>,
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <Truck className="h-4 w-4 text-accent" />
          <span className="font-semibold text-ink">{monthRows.length}</span> deliveries in period
        </div>
        <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openAdd}>
          New Delivery
        </Button>
      </div>

      <DataTable
        columns={columns}
        rows={monthRows}
        searchPlaceholder="Search reference, truck, buyer…"
        rowActions={(d) => [
          { label: 'View details', icon: <Eye className="h-4 w-4" />, onClick: () => setDetail(d) },
          { label: 'Edit', icon: <Pencil className="h-4 w-4" />, onClick: () => openEdit(d) },
          { label: 'Edit history', icon: <History className="h-4 w-4" />, onClick: () => setHistoryOf(d) },
          { label: 'Copy reference', icon: <Copy className="h-4 w-4" />, onClick: () => copyRef(d) },
          { label: 'Delete', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => setConfirmDel(d) },
        ]}
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit Delivery' : 'New Truck Delivery'}
        subtitle={editing ? `Reference ${getDeliveryCode(editing)}` : 'Shared details once, then add one or more trucks.'}
        width="max-w-2xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={save}>{editing ? 'Save changes' : 'Record delivery'}</Button>
          </>
        }
      >
        {/* Section 1: shared delivery information */}
        <p className="mb-3 text-xs font-bold uppercase tracking-widest text-ink-faint">Delivery Information</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Factory" required>
            <Select value={form.factoryId} onChange={(e) => setForm({ ...form, factoryId: e.target.value })}>
              <option value="">Select factory…</option>
              {opts.factories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </Select>
          </Field>
          <Field label="Buyer" required>
            <Select value={form.buyerId} onChange={(e) => setForm({ ...form, buyerId: e.target.value })}>
              <option value="">Select buyer…</option>
              {opts.buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
          <Field label="Date" required>
            <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
          <Field label="Origin">
            <Select value={form.originId} onChange={(e) => setForm({ ...form, originId: e.target.value })}>
              <option value="">Select origin…</option>
              {opts.origins.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </Select>
          </Field>
          <Field label="Supplier">
            <Input value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} placeholder="Supplier" list="dlv-sup" />
            <datalist id="dlv-sup">{opts.suppliers.map((s) => <option key={s.id} value={s.name} />)}</datalist>
          </Field>
          <Field label="Commodity">
            <Select value={form.commodityCode} onChange={(e) => setForm({ ...form, commodityCode: e.target.value })}>
              {opts.productTypes.map((p) => <option key={p.id} value={p.code}>{p.name}</option>)}
            </Select>
          </Field>
        </div>

        {/* Section 2: truck entries */}
        <div className="mb-2 mt-6 flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-widest text-ink-faint">Truck Entries</p>
          <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={addTruck}>Add Another Truck</Button>
        </div>
        <div className="space-y-2">
          {form.trucks.map((t, i) => (
            <div key={t.id} className="flex items-end gap-2 rounded-xl border border-line/60 bg-base-soft/40 p-3">
              <span className="mb-2.5 w-5 text-center text-xs font-bold text-ink-faint">{i + 1}</span>
              <Field label="Truck Plate" className="flex-1">
                <Input
                  value={t.plate}
                  onChange={(e) => updateTruck(t.id, { plate: e.target.value.toUpperCase() })}
                  placeholder="DA 1234 AB"
                  list="dlv-plates"
                />
              </Field>
              <Field label="Quantity (Kg)" className="flex-1">
                <Input
                  type="number"
                  min="0"
                  value={t.quantityKg}
                  onChange={(e) => updateTruck(t.id, { quantityKg: e.target.value })}
                  placeholder="25000"
                />
              </Field>
              <button
                onClick={() => removeTruck(t.id)}
                disabled={form.trucks.length <= 1}
                className="focus-ring mb-1 rounded-lg p-2 text-ink-faint transition-colors hover:text-danger disabled:opacity-30"
                aria-label="Remove truck"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <datalist id="dlv-plates">{opts.truckPlates.map((t) => <option key={t.id} value={t.plate} />)}</datalist>
        </div>

        {/* Live summary */}
        <div className="mt-4 flex items-center justify-between rounded-xl border border-accent/30 bg-accent/8 px-4 py-3">
          <span className="text-sm text-ink-muted">Total Trucks: <span className="font-bold text-ink">{form.trucks.length}</span></span>
          <span className="text-sm text-ink-muted">Total Quantity: <span className="font-display text-lg font-extrabold tabular-nums text-accent">{kg(totalKg / 1000)}</span></span>
        </div>

        <Field label="Notes" className="mt-4">
          <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional notes" />
        </Field>
        {error && <p className="mt-3 text-sm font-medium text-danger">{error}</p>}
      </Modal>

      {/* Detail drawer */}
      <Drawer open={!!detail} onClose={() => setDetail(null)} title="Delivery Details" subtitle={detail ? getDeliveryCode(detail) : ''}>
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Detail label="Factory" value={detail.factory} />
              <Detail label="Buyer" value={detail.buyer} />
              <Detail label="Date" value={formatDateShort(detail.date)} />
              <Detail label="Origin" value={detail.origin} />
              <Detail label="Destination" value={detail.destination} />
              <Detail label="Total Quantity" value={kg(detail.quantityMt)} />
            </div>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-widest text-ink-faint">
                Trucks ({detail.trucks?.length ?? 1})
              </p>
              <div className="overflow-hidden rounded-xl border border-line/60">
                {(detail.trucks && detail.trucks.length
                  ? detail.trucks
                  : [{ id: detail.id, plate: detail.truckPlate, quantityKg: detail.quantityKg }]
                ).map((t) => (
                  <div key={t.id} className="flex items-center justify-between border-b border-line/40 px-3 py-2 text-sm last:border-0">
                    <span className="font-mono text-xs text-ink">{t.plate}</span>
                    <span className="tabular-nums text-ink-muted">{kg(t.quantityKg / 1000)}</span>
                  </div>
                ))}
              </div>
            </div>
            {detail.notes && <Detail label="Notes" value={detail.notes} />}
          </div>
        )}
      </Drawer>

      <Modal open={!!historyOf} onClose={() => setHistoryOf(null)} title="Edit History" subtitle={historyOf ? getDeliveryCode(historyOf) : ''}>
        <HistoryList dataset={dataset} deliveryId={historyOf?.id} />
      </Modal>

      <ConfirmDialog
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        onConfirm={() => confirmDel && remove(confirmDel)}
        title="Delete delivery?"
        message="This permanently removes the parent record and its truck entries. Balances will be recalculated."
        confirmLabel="Delete"
      />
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

function HistoryList({ dataset, deliveryId }: { dataset: Dataset; deliveryId?: string }) {
  const entries = (dataset.editHistory ?? []).filter((e) => e.deliveryId === deliveryId)
  if (!entries.length) return <p className="py-6 text-center text-sm text-ink-faint">No edits recorded.</p>
  return (
    <ul className="space-y-2">
      {entries.map((e) => (
        <li key={e.id} className="rounded-xl border border-line/60 bg-base-soft/50 p-3 text-sm">
          <div className="flex items-center justify-between">
            <Badge tone="accent">{e.field}</Badge>
            <span className="text-xs text-ink-faint">{formatDateShort(e.editedAt)}</span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            <span className="text-danger line-through">{e.previousValue || '∅'}</span>
            {' → '}
            <span className="text-success">{e.newValue || '∅'}</span>
          </p>
        </li>
      ))}
    </ul>
  )
}