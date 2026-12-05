import { useMemo, useState } from 'react'
import { Container as ContainerIcon, Eye, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Container, Dataset, Expedition } from '../types'
import { Badge, Button, ConfirmDialog, Drawer, Field, Input, Modal, Select } from '../components/ui'
import { DataTable } from '../components/DataTable'
import type { Column } from '../components/DataTable'
import { InlineStatusSelect } from '../components/InlineStatusSelect'
import type { InlineOption } from '../components/InlineStatusSelect'
import {
  CONDITION_OPTIONS,
  CUSTOM_PREFIX,
  QUARANTINE_STATUS_OPTIONS,
  TRAVEL_STATUS_OPTIONS,
  applyContainerStatusUpdate,
  buildFullContainerNumber,
  conditionLabel,
  findExpeditionCollision,
  isContainerComplete,
  quarantineStatusLabel,
  selectMonthView,
  summarizeContainers,
  travelStatusLabel,
  validateContainerParts,
  validateCustomExpedition,
} from '../lib/containerEngine'
import { kg, masterOptions, newId } from '../lib/helpers'

type Setter = (updater: (prev: Dataset) => Dataset) => void

const TRAVEL_TONE = { planned: 'neutral', on_board: 'info', arrived: 'success' } as const
const QUAR_TONE = { done: 'success', not_yet: 'warning', submitting: 'info', by_agent: 'violet' } as const
const COND_TONE = { stuffing: 'warning', full: 'info', completed: 'success' } as const

// Dot colour classes for the inline dropdown menus (mirror the badge tones).
const TRAVEL_DOT: Record<string, string> = {
  planned: 'bg-ink-faint',
  on_board: 'bg-info',
  arrived: 'bg-success',
}
const QUAR_DOT: Record<string, string> = {
  done: 'bg-success',
  not_yet: 'bg-warning',
  submitting: 'bg-info',
  by_agent: 'bg-violet',
}
const COND_DOT: Record<string, string> = {
  stuffing: 'bg-warning',
  full: 'bg-info',
  completed: 'bg-success',
}

const TRAVEL_INLINE: InlineOption<Container['travelStatus']>[] = TRAVEL_STATUS_OPTIONS.map((o) => ({
  value: o.value,
  label: o.label,
  tone: TRAVEL_DOT[o.value],
}))
const QUAR_INLINE: InlineOption<Container['quarantineStatus']>[] = QUARANTINE_STATUS_OPTIONS.map((o) => ({
  value: o.value,
  label: o.label,
  tone: QUAR_DOT[o.value],
}))
const COND_INLINE: InlineOption<Container['condition']>[] = CONDITION_OPTIONS.map((o) => ({
  value: o.value,
  label: o.label,
  tone: COND_DOT[o.value],
}))

export function ContainerModule({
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
  const containers = dataset.containers ?? []
  const view = useMemo(() => selectMonthView(containers, { month }), [containers, month])
  const summary = useMemo(() => summarizeContainers(view), [view])

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Container | null>(null)
  const [detail, setDetail] = useState<Container | null>(null)
  const [confirmDel, setConfirmDel] = useState<Container | null>(null)
  const [error, setError] = useState('')

  // Expedition selection: a saved expedition id, or the CUSTOM_PREFIX sentinel.
  const [expeditionChoice, setExpeditionChoice] = useState<string>(opts.expeditions[0]?.id ?? CUSTOM_PREFIX)
  const [customName, setCustomName] = useState('')
  const [customPrefix, setCustomPrefix] = useState('')
  const [containerNumber, setContainerNumber] = useState('')
  const [originId, setOriginId] = useState('')
  const [destination, setDestination] = useState('')
  const [travelStatus, setTravelStatus] = useState<Container['travelStatus']>('planned')
  const [quarantineStatus, setQuarantineStatus] = useState<Container['quarantineStatus']>('not_yet')
  const [condition, setCondition] = useState<Container['condition']>('stuffing')
  const [blNumber, setBlNumber] = useState('')
  const [shipName, setShipName] = useState('')
  const [finalQuantityKg, setFinalQuantityKg] = useState('')
  const [operationalMonth, setOperationalMonth] = useState(month)

  const resetForm = () => {
    setExpeditionChoice(opts.expeditions[0]?.id ?? CUSTOM_PREFIX)
    setCustomName('')
    setCustomPrefix('')
    setContainerNumber('')
    setOriginId('')
    setDestination('')
    setTravelStatus('planned')
    setQuarantineStatus('not_yet')
    setCondition('stuffing')
    setBlNumber('')
    setShipName('')
    setFinalQuantityKg('')
    setOperationalMonth(month)
  }

  const openAdd = () => {
    setEditing(null)
    resetForm()
    setError('')
    setOpen(true)
  }

  const openEdit = (c: Container) => {
    setEditing(c)
    // Preserve the original prefix/number exactly; editing never re-derives them
    // from a (possibly renamed) master expedition.
    setExpeditionChoice(c.expeditionId || CUSTOM_PREFIX)
    setCustomName('')
    setCustomPrefix(c.prefix)
    setContainerNumber(c.containerNumber)
    setOriginId(c.originId)
    setDestination(c.destination)
    setTravelStatus(c.travelStatus)
    setQuarantineStatus(c.quarantineStatus)
    setCondition(c.condition)
    setBlNumber(c.blNumber)
    setShipName(c.shipName)
    setFinalQuantityKg(c.finalQuantityKg != null ? String(c.finalQuantityKg) : '')
    setOperationalMonth(c.operationalMonth)
    setError('')
    setOpen(true)
  }

  // The effective prefix for the live preview / save. While editing we keep the
  // record's own prefix so a master rename can never silently rewrite history.
  const effectivePrefix =
    editing != null
      ? editing.prefix
      : expeditionChoice === CUSTOM_PREFIX
        ? customPrefix
        : opts.expeditions.find((e) => e.id === expeditionChoice)?.prefix ?? ''

  const save = () => {
    const validation = validateContainerParts(effectivePrefix, containerNumber)
    if (validation.error) return setError(validation.error)
    const fullNumber = buildFullContainerNumber(validation.prefix, validation.containerNumber)
    const duplicate = containers.find((c) => c.fullContainerNumber === fullNumber && c.id !== editing?.id)
    if (duplicate) return setError(`Container ${fullNumber} already exists.`)

    const origin = opts.origins.find((o) => o.id === originId)
    const now = new Date().toISOString()

    // Resolve the expedition: a new custom expedition is persisted to Master Data
    // (deduped by name/prefix) so it is reusable; edits keep their original link.
    let expeditionId = editing?.expeditionId ?? ''
    let expeditionName = editing?.expedition ?? 'Expedition'
    let newExpedition: Expedition | null = null

    if (editing) {
      expeditionId = editing.expeditionId
      expeditionName = editing.expedition
    } else if (expeditionChoice === CUSTOM_PREFIX) {
      const v = validateCustomExpedition(customName, customPrefix)
      if (v.error) return setError(v.error)
      const collision = findExpeditionCollision(opts.expeditions, v.name, v.prefix)
      if (collision) {
        expeditionId = collision.id
        expeditionName = collision.name
      } else {
        expeditionId = newId('exp')
        expeditionName = v.name
        newExpedition = { id: expeditionId, name: v.name, prefix: v.prefix }
      }
    } else {
      const expedition = opts.expeditions.find((e) => e.id === expeditionChoice)
      expeditionId = expedition?.id ?? ''
      expeditionName = expedition?.name ?? 'Expedition'
    }

    if (editing) {
      setDataset((prev) => ({
        ...prev,
        containers: (prev.containers ?? []).map((c) =>
          c.id === editing.id
            ? {
                ...c,
                expeditionId,
                expedition: expeditionName,
                prefix: validation.prefix,
                containerNumber: validation.containerNumber,
                fullContainerNumber: fullNumber,
                originId,
                origin: origin?.name ?? c.origin,
                destination,
                travelStatus,
                quarantineStatus,
                condition,
                blNumber,
                shipName,
                finalQuantityKg: finalQuantityKg ? Number(finalQuantityKg) : null,
                updatedAt: now,
                updatedAtBy: 'Local Operator',
              }
            : c,
        ),
      }))
      notify('Container updated')
    } else {
      const record: Container = {
        id: newId('cnt'),
        expeditionId,
        expedition: expeditionName,
        prefix: validation.prefix,
        containerNumber: validation.containerNumber,
        fullContainerNumber: fullNumber,
        originId,
        origin: origin?.name ?? 'Origin',
        destination,
        travelStatus,
        quarantineStatus,
        condition,
        blNumber,
        shipName,
        finalQuantityKg: finalQuantityKg ? Number(finalQuantityKg) : null,
        operationalMonth: operationalMonth || month,
        // A container registered directly as Completed is historical from day one.
        completionDate: condition === 'completed' ? now : null,
        createdAt: now,
        updatedAt: now,
        createdBy: 'Local Operator',
        updatedAtBy: 'Local Operator',
      }
      setDataset((prev) => ({
        ...prev,
        containers: [record, ...(prev.containers ?? [])],
        expeditions: newExpedition ? [...(prev.expeditions ?? []), newExpedition] : prev.expeditions,
      }))
      notify(newExpedition ? `Container registered · ${newExpedition.name} saved to Master Data` : 'Container registered')
    }
    setOpen(false)
  }

  // Inline status change: update only the targeted field, persist immediately,
  // and maintain the derived completionDate (Condition = Completed only) rule.
  const changeStatus = (
    c: Container,
    update: Partial<Pick<Container, 'originId' | 'travelStatus' | 'quarantineStatus' | 'condition'>>,
  ) => {
    const now = new Date().toISOString()
    setDataset((prev) => ({
      ...prev,
      containers: (prev.containers ?? []).map((x) =>
        x.id === c.id ? applyContainerStatusUpdate(x, update, now, 'Local Operator') : x,
      ),
    }))
    setDetail((d) => (d && d.id === c.id ? applyContainerStatusUpdate(d, update, now, 'Local Operator') : d))
  }

  const remove = (c: Container) => {
    setDataset((prev) => ({ ...prev, containers: (prev.containers ?? []).filter((x) => x.id !== c.id) }))
    notify('Container deleted')
  }

  const columns: Column<Container>[] = [
    { key: 'num', header: 'Container', sortValue: (c) => c.fullContainerNumber, render: (c) => <span className="font-mono text-xs font-semibold text-accent">{c.fullContainerNumber}</span> },
    { key: 'exp', header: 'Expedition', sortValue: (c) => c.expedition, render: (c) => c.expedition },
    {
      key: 'origin',
      header: 'Origin',
      sortValue: (c) => c.origin,
      render: (c) => (
        <InlineStatusSelect
          value={c.originId}
          options={opts.origins.map((o) => ({ value: o.id, label: o.name }))}
          onChange={(id) => {
            const origin = opts.origins.find((o) => o.id === id)
            changeStatus(c, { originId: id, origin: origin?.name ?? c.origin } as Partial<
              Pick<Container, 'originId' | 'travelStatus' | 'quarantineStatus' | 'condition'>
            >)
          }}
          renderValue={() => <span className="text-sm text-ink">{c.origin}</span>}
          ariaLabel={`Change origin for ${c.fullContainerNumber}`}
        />
      ),
    },
    {
      key: 'travel',
      header: 'Travel',
      render: (c) => (
        <InlineStatusSelect
          value={c.travelStatus}
          options={TRAVEL_INLINE}
          onChange={(v) => changeStatus(c, { travelStatus: v })}
          renderValue={(v) => <Badge tone={TRAVEL_TONE[v]} dot>{travelStatusLabel(v)}</Badge>}
          ariaLabel={`Change travel status for ${c.fullContainerNumber}`}
        />
      ),
    },
    {
      key: 'quar',
      header: 'Quarantine',
      render: (c) => (
        <InlineStatusSelect
          value={c.quarantineStatus}
          options={QUAR_INLINE}
          onChange={(v) => changeStatus(c, { quarantineStatus: v })}
          renderValue={(v) => <Badge tone={QUAR_TONE[v]}>{quarantineStatusLabel(v)}</Badge>}
          ariaLabel={`Change quarantine status for ${c.fullContainerNumber}`}
        />
      ),
    },
    {
      key: 'cond',
      header: 'Condition',
      render: (c) => (
        <InlineStatusSelect
          value={c.condition}
          options={COND_INLINE}
          onChange={(v) => changeStatus(c, { condition: v })}
          renderValue={(v) => <Badge tone={COND_TONE[v]}>{conditionLabel(v)}</Badge>}
          ariaLabel={`Change condition for ${c.fullContainerNumber}`}
        />
      ),
    },
    { key: 'qty', header: 'Final Qty (Kg)', align: 'right', sortValue: (c) => c.finalQuantityKg ?? 0, render: (c) => (c.finalQuantityKg != null ? kg(c.finalQuantityKg / 1000) : '—') },
  ]

  const isCustom = expeditionChoice === CUSTOM_PREFIX
  const previewPrefix = effectivePrefix

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Active" value={summary.total - summary.completed} />
        <Stat label="On Board" value={summary.onBoard} />
        <Stat label="Pending Quarantine" value={summary.pendingQuarantine} />
        <Stat label="Completed" value={summary.completed} />
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-ink-muted"><ContainerIcon className="h-4 w-4 text-accent" /> Click any status to update it inline. Completed containers stay in history.</div>
        <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openAdd}>Register Container</Button>
      </div>

      <DataTable
        columns={columns}
        rows={view}
        searchPlaceholder="Search container, BL, vessel…"
        rowActions={(c) => [
          { label: 'View', icon: <Eye className="h-4 w-4" />, onClick: () => setDetail(c) },
          { label: 'Edit', icon: <Pencil className="h-4 w-4" />, onClick: () => openEdit(c) },
          { label: 'Delete', icon: <Trash2 className="h-4 w-4" />, tone: 'danger', onClick: () => setConfirmDel(c) },
        ]}
      />

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit Container' : 'Register Container'} subtitle="Prefix is derived from the expedition. Custom expeditions are saved to Master Data." width="max-w-2xl"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" onClick={save}>{editing ? 'Save changes' : 'Register'}</Button></>}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Expedition" required>
            <Select value={expeditionChoice} disabled={!!editing} onChange={(e) => { setExpeditionChoice(e.target.value); setError('') }}>
              <option value="">Select expedition…</option>
              {opts.expeditions.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.prefix})</option>)}
              {!editing && <option value={CUSTOM_PREFIX}>Other Expeditions…</option>}
            </Select>
          </Field>
          {isCustom && !editing ? (
            <>
              <Field label="Expedition name" required hint="Saved to Master Data for reuse.">
                <Input value={customName} onChange={(e) => { setCustomName(e.target.value); setError('') }} placeholder="e.g. Custom Expedition A" />
              </Field>
              <Field label="Container prefix" required hint="2–4 letters, e.g. MRTU.">
                <Input value={customPrefix} onChange={(e) => { setCustomPrefix(e.target.value.toUpperCase()); setError('') }} placeholder="MRTU" className="font-mono" />
              </Field>
            </>
          ) : null}
          <Field label="Container number" required hint={previewPrefix ? `Enters as ${previewPrefix || '…'}0000000. 6–10 digits.` : '6–10 digits, leading zeros preserved.'}>
            <Input value={containerNumber} onChange={(e) => { setContainerNumber(e.target.value); setError('') }} placeholder="2870621" className="font-mono" />
          </Field>
          <div className="rounded-xl border border-line/60 bg-base-soft/40 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Preview</p>
            <p className="mt-0.5 font-mono text-base font-bold text-accent">{buildFullContainerNumber(previewPrefix, containerNumber) || '—'}</p>
          </div>
          <Field label="Origin">
            <Select value={originId} onChange={(e) => setOriginId(e.target.value)}>
              <option value="">Select origin…</option>
              {opts.origins.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </Select>
          </Field>
          <Field label="Destination"><Input value={destination} onChange={(e) => setDestination(e.target.value)} list="cnt-dest" /><datalist id="cnt-dest">{opts.destinations.map((d) => <option key={d.id} value={d.name} />)}</datalist></Field>
          <Field label="Travel status">
            <Select value={travelStatus} onChange={(e) => setTravelStatus(e.target.value as Container['travelStatus'])}>
              {TRAVEL_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </Field>
          <Field label="Quarantine status">
            <Select value={quarantineStatus} onChange={(e) => setQuarantineStatus(e.target.value as Container['quarantineStatus'])}>
              {QUARANTINE_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </Field>
          <Field label="Condition">
            <Select value={condition} onChange={(e) => setCondition(e.target.value as Container['condition'])}>
              {CONDITION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </Field>
          <Field label="Final quantity (KG)"><Input type="number" min="0" value={finalQuantityKg} onChange={(e) => setFinalQuantityKg(e.target.value)} /></Field>
          <Field label="BL number"><Input value={blNumber} onChange={(e) => setBlNumber(e.target.value)} /></Field>
          <Field label="Vessel"><Input value={shipName} onChange={(e) => setShipName(e.target.value)} /></Field>
        </div>
        {error && <p className="mt-3 text-sm font-medium text-danger">{error}</p>}
      </Modal>

      <Drawer open={!!detail} onClose={() => setDetail(null)} title="Container Details" subtitle={detail?.fullContainerNumber}>
        {detail && (
          <div className="grid grid-cols-2 gap-3">
            <Detail label="Expedition" value={detail.expedition} />
            <Detail label="Origin" value={detail.origin} />
            <Detail label="Destination" value={detail.destination || '—'} />
            <Detail label="Travel" value={travelStatusLabel(detail.travelStatus)} />
            <Detail label="Quarantine" value={quarantineStatusLabel(detail.quarantineStatus)} />
            <Detail label="Condition" value={conditionLabel(detail.condition)} />
            <Detail label="BL Number" value={detail.blNumber || '—'} />
            <Detail label="Vessel" value={detail.shipName || '—'} />
            <Detail label="Final Qty" value={detail.finalQuantityKg != null ? kg(detail.finalQuantityKg / 1000) : '—'} />
            <Detail label="Operational Month" value={detail.operationalMonth} />
            {isContainerComplete(detail) && <Detail label="Completed" value={detail.completionDate ? detail.completionDate.slice(0, 10) : 'Yes'} />}
          </div>
        )}
      </Drawer>

      <ConfirmDialog open={!!confirmDel} onClose={() => setConfirmDel(null)} onConfirm={() => confirmDel && remove(confirmDel)} title="Delete container?" confirmLabel="Delete" />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="card p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-xl font-bold tabular-nums text-ink">{value}</p>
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