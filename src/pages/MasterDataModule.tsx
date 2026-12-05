import { useMemo, useState } from 'react'
import { Building2, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Dataset } from '../types'
import { Badge, Button, ConfirmDialog, Field, Input, Modal, Select } from '../components/ui'
import { DataTable } from '../components/DataTable'
import type { Column } from '../components/DataTable'
import { newId } from '../lib/helpers'

type Setter = (updater: (prev: Dataset) => Dataset) => void
type CollectionKey = 'factories' | 'buyers' | 'suppliers' | 'truckPlates' | 'drivers' | 'expeditions' | 'originRegions' | 'productTypes'

interface Row {
  id: string
  name: string
  detail: string
  status: string
}

const COLLECTIONS: Array<{ key: CollectionKey; label: string }> = [
  { key: 'factories', label: 'Factories' },
  { key: 'buyers', label: 'Buyers' },
  { key: 'suppliers', label: 'Suppliers' },
  { key: 'truckPlates', label: 'Truck Plates' },
  { key: 'drivers', label: 'Drivers' },
  { key: 'expeditions', label: 'Expeditions' },
  { key: 'originRegions', label: 'Origins' },
  { key: 'productTypes', label: 'Product Types' },
]

export function MasterDataModule({
  dataset,
  setDataset,
  notify,
}: {
  dataset: Dataset
  setDataset: Setter
  notify: (message: string, tone?: 'success' | 'error') => void
}) {
  const [collection, setCollection] = useState<CollectionKey>('factories')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Row | null>(null)
  const [confirmDel, setConfirmDel] = useState<Row | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', detail: '', status: 'active' })

  const rows: Row[] = useMemo(() => toRows(dataset, collection), [dataset, collection])
  const activeLabel = COLLECTIONS.find((c) => c.key === collection)?.label ?? ''

  const openAdd = () => {
    setEditing(null)
    setForm({ name: '', detail: '', status: 'active' })
    setError('')
    setOpen(true)
  }
  const openEdit = (r: Row) => {
    setEditing(r)
    setForm({ name: r.name, detail: r.detail, status: r.status })
    setError('')
    setOpen(true)
  }

  const save = () => {
    if (!form.name.trim()) return setError('Name is required.')
    if (editing) {
      setDataset((prev) => updateRow(prev, collection, editing.id, form))
      notify('Updated')
    } else {
      setDataset((prev) => insertRow(prev, collection, { id: newId(collection.slice(0, 3)), ...form }))
      notify('Added')
    }
    setOpen(false)
  }

  const remove = (r: Row) => {
    setDataset((prev) => deleteRow(prev, collection, r.id))
    notify('Deleted')
  }

  const columns: Column<Row>[] = [
    { key: 'name', header: 'Name', sortValue: (r) => r.name, render: (r) => <span className="font-medium text-ink">{r.name}</span> },
    { key: 'detail', header: 'Detail', render: (r) => <span className="text-ink-muted">{r.detail || '—'}</span> },
    { key: 'status', header: 'Status', render: (r) => <Badge tone={r.status === 'active' ? 'success' : 'neutral'} dot>{r.status}</Badge> },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {COLLECTIONS.map((c) => (
          <button
            key={c.key}
            onClick={() => setCollection(c.key)}
            className={`focus-ring rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors ${
              collection === c.key ? 'border-accent/50 bg-accent/12 text-ink' : 'border-line/70 bg-surface text-ink-muted hover:text-ink'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-ink-muted"><Building2 className="h-4 w-4 text-accent" /> {rows.length} {activeLabel.toLowerCase()}</div>
        <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openAdd}>Add {activeLabel.slice(0, -1) || 'item'}</Button>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        searchPlaceholder={`Search ${activeLabel.toLowerCase()}…`}
        rowActions={(r) => [
          { label: 'Edit', icon: <Pencil className="h-4 w-4" />, onClick: () => openEdit(r) },
          { label: 'Delete', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => setConfirmDel(r) },
        ]}
      />

      <Modal open={open} onClose={() => setOpen(false)} title={`${editing ? 'Edit' : 'Add'} ${activeLabel.slice(0, -1)}`} width="max-w-md"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" onClick={save}>{editing ? 'Save' : 'Add'}</Button></>}>
        <div className="space-y-4">
          <Field label="Name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label={fieldLabel(collection)}><Input value={form.detail} onChange={(e) => setForm({ ...form, detail: e.target.value })} /></Field>
          <Field label="Status">
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
          {error && <p className="text-sm font-medium text-danger">{error}</p>}
        </div>
      </Modal>

      <ConfirmDialog open={!!confirmDel} onClose={() => setConfirmDel(null)} onConfirm={() => confirmDel && remove(confirmDel)} title={`Delete ${activeLabel.slice(0, -1)}?`} confirmLabel="Delete" />
    </div>
  )
}

function fieldLabel(key: CollectionKey): string {
  switch (key) {
    case 'buyers': return 'Company name'
    case 'suppliers': return 'Company name'
    case 'truckPlates': return 'Plate'
    case 'drivers': return 'Phone'
    case 'expeditions': return 'Prefix'
    case 'originRegions': return 'Province'
    case 'productTypes': return 'Code'
    default: return 'Code / detail'
  }
}

function toRows(dataset: Dataset, key: CollectionKey): Row[] {
  switch (key) {
    case 'factories':
      return dataset.factories.map((f) => ({ id: f.id, name: f.name, detail: f.code, status: f.status }))
    case 'buyers':
      return dataset.buyers.map((b) => ({ id: b.id, name: b.name, detail: b.companyName, status: b.status }))
    case 'suppliers':
      return (dataset.suppliers ?? []).map((s) => ({ id: s.id, name: s.name, detail: s.companyName ?? '', status: s.status }))
    case 'truckPlates':
      return (dataset.truckPlates ?? []).map((t) => ({ id: t.id, name: t.plate, detail: '', status: t.status }))
    case 'drivers':
      return (dataset.drivers ?? []).map((d) => ({ id: d.id, name: d.name, detail: d.phone ?? '', status: d.status }))
    case 'expeditions':
      return (dataset.expeditions ?? []).map((e) => ({ id: e.id, name: e.name, detail: e.prefix, status: 'active' }))
    case 'originRegions':
      return (dataset.originRegions ?? []).map((o) => ({ id: o.id, name: o.name, detail: o.province, status: o.status ?? 'active' }))
    case 'productTypes':
      return (dataset.productTypes ?? []).map((p) => ({ id: p.id, name: p.name, detail: p.code, status: p.status }))
  }
}

function insertRow(dataset: Dataset, key: CollectionKey, row: { id: string; name: string; detail: string; status: string }): Dataset {
  const status = row.status as 'active' | 'inactive'
  switch (key) {
    case 'factories':
      return { ...dataset, factories: [...dataset.factories, { id: row.id, name: row.name, code: row.detail, status }] }
    case 'buyers':
      return { ...dataset, buyers: [...dataset.buyers, { id: row.id, name: row.name, code: row.detail, companyName: row.detail, location: '', status }] }
    case 'suppliers':
      return { ...dataset, suppliers: [...(dataset.suppliers ?? []), { id: row.id, name: row.name, companyName: row.detail, status }] }
    case 'truckPlates':
      return { ...dataset, truckPlates: [...(dataset.truckPlates ?? []), { id: row.id, plate: row.name, status }] }
    case 'drivers':
      return { ...dataset, drivers: [...(dataset.drivers ?? []), { id: row.id, name: row.name, phone: row.detail, status }] }
    case 'expeditions':
      return { ...dataset, expeditions: [...(dataset.expeditions ?? []), { id: row.id, name: row.name, prefix: row.detail.toUpperCase() }] }
    case 'originRegions':
      return { ...dataset, originRegions: [...(dataset.originRegions ?? []), { id: row.id, name: row.name, code: row.detail, province: row.detail, status }] }
    case 'productTypes':
      return { ...dataset, productTypes: [...(dataset.productTypes ?? []), { id: row.id, name: row.name, code: row.detail.toUpperCase(), status }] }
  }
}

function updateRow(dataset: Dataset, key: CollectionKey, id: string, form: { name: string; detail: string; status: string }): Dataset {
  const status = form.status as 'active' | 'inactive'
  switch (key) {
    case 'factories':
      return { ...dataset, factories: dataset.factories.map((f) => (f.id === id ? { ...f, name: form.name, code: form.detail, status } : f)) }
    case 'buyers':
      return { ...dataset, buyers: dataset.buyers.map((b) => (b.id === id ? { ...b, name: form.name, companyName: form.detail, code: form.detail, status } : b)) }
    case 'suppliers':
      return { ...dataset, suppliers: (dataset.suppliers ?? []).map((s) => (s.id === id ? { ...s, name: form.name, companyName: form.detail, status } : s)) }
    case 'truckPlates':
      return { ...dataset, truckPlates: (dataset.truckPlates ?? []).map((t) => (t.id === id ? { ...t, plate: form.name, status } : t)) }
    case 'drivers':
      return { ...dataset, drivers: (dataset.drivers ?? []).map((d) => (d.id === id ? { ...d, name: form.name, phone: form.detail, status } : d)) }
    case 'expeditions':
      return { ...dataset, expeditions: (dataset.expeditions ?? []).map((e) => (e.id === id ? { ...e, name: form.name, prefix: form.detail.toUpperCase() } : e)) }
    case 'originRegions':
      return { ...dataset, originRegions: (dataset.originRegions ?? []).map((o) => (o.id === id ? { ...o, name: form.name, province: form.detail, code: form.detail, status } : o)) }
    case 'productTypes':
      return { ...dataset, productTypes: (dataset.productTypes ?? []).map((p) => (p.id === id ? { ...p, name: form.name, code: form.detail.toUpperCase(), status } : p)) }
  }
}

function deleteRow(dataset: Dataset, key: CollectionKey, id: string): Dataset {
  switch (key) {
    case 'factories':
      return { ...dataset, factories: dataset.factories.filter((f) => f.id !== id) }
    case 'buyers':
      return { ...dataset, buyers: dataset.buyers.filter((b) => b.id !== id) }
    case 'suppliers':
      return { ...dataset, suppliers: (dataset.suppliers ?? []).filter((s) => s.id !== id) }
    case 'truckPlates':
      return { ...dataset, truckPlates: (dataset.truckPlates ?? []).filter((t) => t.id !== id) }
    case 'drivers':
      return { ...dataset, drivers: (dataset.drivers ?? []).filter((d) => d.id !== id) }
    case 'expeditions':
      return { ...dataset, expeditions: (dataset.expeditions ?? []).filter((e) => e.id !== id) }
    case 'originRegions':
      return { ...dataset, originRegions: (dataset.originRegions ?? []).filter((o) => o.id !== id) }
    case 'productTypes':
      return { ...dataset, productTypes: (dataset.productTypes ?? []).filter((p) => p.id !== id) }
  }
}