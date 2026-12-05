import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { ChevronDown, ChevronUp, ChevronsUpDown, Inbox, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState, Input } from './ui'
import { RowActionMenu } from './ActionMenu'

/* ============================================================================
 * DATA TABLE — premium table with search, sort, pagination, three-dot menu.
 * ========================================================================== */

export interface Column<T> {
  key: string
  header: ReactNode
  render: (row: T) => ReactNode
  sortValue?: (row: T) => string | number
  className?: string
  align?: 'left' | 'right' | 'center'
}

export interface RowMenuAction<T> {
  label: string
  icon?: ReactNode
  onClick: (row: T) => void
  tone?: 'default' | 'danger'
}

export function DataTable<T extends { id: string }>({
  columns,
  rows,
  searchable = true,
  searchPlaceholder = 'Search…',
  searchValue,
  onSearchChange,
  rowActions,
  pageSize = 10,
  emptyTitle = 'No records',
  emptyMessage,
  toolbar,
  footer,
}: {
  columns: Column<T>[]
  rows: T[]
  searchable?: boolean
  searchPlaceholder?: string
  searchValue?: string
  onSearchChange?: (value: string) => void
  rowActions?: (row: T) => RowMenuAction<T>[]
  pageSize?: number
  emptyTitle?: string
  emptyMessage?: ReactNode
  toolbar?: ReactNode
  footer?: ReactNode
}) {
  const [internalSearch, setInternalSearch] = useState('')
  const search = searchValue ?? internalSearch
  const setSearch = onSearchChange ?? setInternalSearch

  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    let out = rows
    if (q) {
      out = rows.filter((row) =>
        columns.some((col) => {
          const raw = col.sortValue ? col.sortValue(row) : undefined
          return String(raw ?? '').toLowerCase().includes(q)
        }),
      )
    }
    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey)
      if (col?.sortValue) {
        out = [...out].sort((a, b) => {
          const av = col.sortValue!(a)
          const bv = col.sortValue!(b)
          if (av < bv) return sortDir === 'asc' ? -1 : 1
          if (av > bv) return sortDir === 'asc' ? 1 : -1
          return 0
        })
      }
    }
    return out
  }, [rows, columns, search, sortKey, sortDir])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const alignClass = (align?: Column<T>['align']) =>
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'

  return (
    <div className="card overflow-hidden">
      {(searchable || toolbar) && (
        <div className="flex flex-col gap-3 border-b border-line/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 items-center gap-2">
            {searchable && (
              <div className="relative w-full max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                  placeholder={searchPlaceholder}
                  className="pl-9"
                />
              </div>
            )}
            {toolbar}
          </div>
          {footer ? <div className="flex items-center gap-2">{footer}</div> : null}
        </div>
      )}

      {pageRows.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" />}
          title={emptyTitle}
          message={emptyMessage}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line/60 bg-base-soft/40">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={clsx(
                      'whitespace-nowrap px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-ink-muted',
                      alignClass(col.align),
                    )}
                  >
                    {col.sortValue ? (
                      <button
                        onClick={() => toggleSort(col.key)}
                        className="focus-ring inline-flex items-center gap-1 rounded transition-colors hover:text-ink"
                      >
                        {col.header}
                        {sortKey === col.key ? (
                          sortDir === 'asc' ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )
                        ) : (
                          <ChevronsUpDown className="h-3.5 w-3.5 opacity-40" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                ))}
                {rowActions && <th className="w-12 px-2" />}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row) => (
                <tr
                  key={row.id}
                  className="group border-b border-line/40 transition-colors last:border-0 hover:bg-surface-raised/50"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={clsx('px-4 py-3 text-ink', alignClass(col.align), col.className)}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                  {rowActions && (
                    <td className="px-2 py-3 text-right">
                      <RowActionMenu
                        actions={rowActions(row).map((a) => ({
                          label: a.label,
                          icon: a.icon,
                          tone: a.tone,
                          onClick: () => a.onClick(row),
                        }))}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > pageSize && (
        <div className="flex items-center justify-between border-t border-line/60 px-4 py-3 text-xs text-ink-muted">
          <span>
            {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of{' '}
            {filtered.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="focus-ring rounded-lg border border-line/70 px-2.5 py-1 font-medium transition-colors hover:bg-surface-raised disabled:opacity-40"
            >
              Prev
            </button>
            <span className="px-2">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="focus-ring rounded-lg border border-line/70 px-2.5 py-1 font-medium transition-colors hover:bg-surface-raised disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}