const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

const numberFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
})

const integerFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
})

export function formatNumber(value: number | null | undefined, digits = 2) {
  if (value == null || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(value)
}

export function formatInteger(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return '—'
  return integerFormatter.format(value)
}

export function formatQuantity(valueMt: number | null | undefined, digits = 0) {
  if (valueMt == null || !Number.isFinite(valueMt)) return '—'
  return `${numberFormatter.format(Number((valueMt * 1000).toFixed(digits)))} KG`
}

export function formatKgNumber(valueMt: number | null | undefined, digits = 0) {
  if (valueMt == null || !Number.isFinite(valueMt)) return '—'
  return numberFormatter.format(Number((valueMt * 1000).toFixed(digits)))
}

export function formatNumberOnly(value: number | null | undefined, digits = 2) {
  if (value == null || !Number.isFinite(value)) return '—'
  return numberFormatter.format(Number(value.toFixed(digits)))
}

export function formatIdr(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return '—'
  return idrFormatter.format(Math.round(value))
}

export function formatCompactIdr(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  if (abs >= 1_000_000_000) return `Rp ${(value / 1_000_000_000).toFixed(2)}B`
  if (abs >= 1_000_000) return `Rp ${(value / 1_000_000).toFixed(1)}M`
  if (abs >= 1_000) return `Rp ${(value / 1_000).toFixed(0)}K`
  return formatIdr(value)
}

export function formatPct(value: number | null | undefined, digits = 1) {
  if (value == null || !Number.isFinite(value)) return '—'
  return `${value.toFixed(digits)}%`
}

export function formatDate(value: string | null | undefined, style: 'short' | 'long' = 'short') {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: style === 'long' ? 'long' : 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export function formatDateTimeShort(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Makassar',
  }).format(date)
}

export function formatDateCompact(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(date)
}

export function monthLabel(month: string, style: 'long' | 'short' = 'long') {
  if (!month) return '—'
  const date = new Date(`${month}-01T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return month
  return new Intl.DateTimeFormat('en-GB', {
    month: style,
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export function monthOnlyLabel(month: string) {
  if (!month) return '—'
  const date = new Date(`${month}-01T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return month
  return new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(date)
}

export function isoWeek(dateString: string) {
  const date = new Date(`${dateString.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return 0
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const day = target.getUTCDay() || 7
  target.setUTCDate(target.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1))
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
}

export function weekOfMonth(dateString: string) {
  const day = Number(dateString.slice(8, 10))
  return Math.min(4, Math.floor((day - 1) / 7) + 1)
}

export function todayISO() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Makassar',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(new Date())
      .map((part) => [part.type, part.value]),
  )
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function currentMonth() {
  return todayISO().slice(0, 7)
}

/** Shift a YYYY-MM key by `delta` months (handles year rollover). */
export function shiftMonth(month: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  if (!match) return month
  let year = Number(match[1])
  let monthIndex = Number(match[2]) - 1 + delta
  year += Math.floor(monthIndex / 12)
  monthIndex = ((monthIndex % 12) + 12) % 12
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`
}

export function formatTodayLong() {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Makassar',
  }).format(new Date())
}

export function daysBetween(from: string, to: string) {
  const start = new Date(`${from}T00:00:00Z`).getTime()
  const end = new Date(`${to}T00:00:00Z`).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 1
  return Math.max(1, Math.round((end - start) / 86_400_000) + 1)
}

export function percent(part: number, total: number) {
  if (!total) return 0
  return (part / total) * 100
}

export function safeNumber(value: unknown) {
  if (value == null || value === '') return 0
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export function titleCase(value: string) {
  return value
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}