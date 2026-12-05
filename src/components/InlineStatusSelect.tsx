import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { Check, ChevronDown, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Z } from './ActionMenu'

/* ============================================================================
 * INLINE STATUS DROPDOWN
 * ----------------------------------------------------------------------------
 * A compact, click-to-edit control that renders its current value as a badge-
 * like trigger. Selecting an option calls `onChange` immediately (the parent
 * persists). Rendered via createPortal into document.body so it is NEVER clipped
 * by the table's overflow-x-auto wrapper, cards, or scroll containers, and it
 * flips/clamps against the viewport exactly like the shared ActionMenu.
 * ========================================================================== */

export interface InlineOption<T extends string> {
  value: T
  label: string
  /** Optional leading dot/badge tone so the menu mirrors the table styling. */
  tone?: string
}

const MENU_WIDTH = 184
const GAP = 6
const MARGIN = 8

// Single-open coordination across every inline dropdown on the page.
let activeCloser: (() => void) | null = null
function claimExclusive(closer: () => void) {
  if (activeCloser && activeCloser !== closer) activeCloser()
  activeCloser = closer
}
function releaseExclusive(closer: () => void) {
  if (activeCloser === closer) activeCloser = null
}

export function InlineStatusSelect<T extends string>({
  value,
  options,
  onChange,
  renderValue,
  ariaLabel,
  disabled = false,
}: {
  value: T
  options: ReadonlyArray<InlineOption<T>>
  onChange: (value: T) => void
  /** How the current value is displayed in the trigger (e.g. a Badge). */
  renderValue?: (value: T) => ReactNode
  ariaLabel?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ top: 0, left: 0, ready: false })

  const closeRef = useRef<() => void>(() => {})
  closeRef.current = () => setOpen(false)
  const closerRef = useRef<(() => void) | null>(null)
  if (!closerRef.current) closerRef.current = () => closeRef.current()
  useEffect(() => {
    if (open) claimExclusive(closerRef.current!)
    return () => releaseExclusive(closerRef.current!)
  }, [open])

  const reposition = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const menuHeight = menuRef.current?.offsetHeight || options.length * 36 + 8
    const vh = window.innerHeight
    const vw = window.innerWidth

    let top = rect.bottom + GAP
    if (top + menuHeight > vh - MARGIN) {
      const above = rect.top - GAP - menuHeight
      top = above >= MARGIN ? above : Math.max(MARGIN, vh - menuHeight - MARGIN)
    }
    let left = rect.left
    left = Math.min(Math.max(MARGIN, left), vw - MENU_WIDTH - MARGIN)

    setPos((prev) =>
      prev.top === top && prev.left === left && prev.ready ? prev : { top, left, ready: true },
    )
  }, [options.length])

  useLayoutEffect(() => {
    if (open) reposition()
    else setPos((p) => (p.ready ? { ...p, ready: false } : p))
  }, [open, reposition])

  useEffect(() => {
    if (open) reposition()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, options.length])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
        return
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      const items = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')
      if (!items || items.length === 0) return
      e.preventDefault()
      const current = document.activeElement as HTMLElement
      const idx = Array.prototype.indexOf.call(items, current)
      const next =
        e.key === 'ArrowDown' ? (idx + 1) % items.length : idx <= 0 ? items.length - 1 : idx - 1
      items[next].focus()
    }
    const onMove = () => reposition()
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onMove)
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [open, reposition])

  const choose = (next: T) => {
    if (next === value || saving) {
      setOpen(false)
      return
    }
    setSaving(true)
    setOpen(false)
    try {
      onChange(next)
    } finally {
      // The dataset update is synchronous (local-first); clear the indicator on
      // the next tick so a brief spinner is visible even for instant saves.
      setTimeout(() => setSaving(false), 250)
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled || saving}
        onClick={() => setOpen((v) => !v)}
        className={clsx(
          'focus-ring group/inline inline-flex items-center gap-1 rounded-full transition-colors',
          'disabled:cursor-not-allowed disabled:opacity-70',
          !disabled && !saving && 'hover:ring-2 hover:ring-accent/30',
        )}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {saving ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line/70 bg-surface-raised px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
            <Loader2 className="h-3 w-3 animate-spin" /> Saving…
          </span>
        ) : (
          <>
            {renderValue ? renderValue(value) : <span>{value}</span>}
            <ChevronDown className="h-3 w-3 text-ink-faint transition-transform group-hover/inline:text-ink-muted" />
          </>
        )}
      </button>

      {open &&
        createPortal(
          <>
            <div
              className="fixed inset-0"
              style={{ zIndex: Z.overlay }}
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              ref={menuRef}
              role="menu"
              aria-label={ariaLabel}
              className={clsx(
                'fixed animate-slide-up overflow-hidden rounded-xl border border-line/70 bg-surface-raised p-1 shadow-pop',
                !pos.ready && 'invisible',
              )}
              style={{ top: pos.top, left: pos.left, width: MENU_WIDTH, zIndex: Z.dropdown }}
            >
              {options.map((opt) => {
                const selected = opt.value === value
                return (
                  <button
                    key={opt.value}
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => choose(opt.value)}
                    className={clsx(
                      'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                      selected
                        ? 'bg-accent/12 text-ink'
                        : 'text-ink-muted hover:bg-surface hover:text-ink',
                    )}
                  >
                    <span className="inline-flex items-center gap-2">
                      {opt.tone ? (
                        <span className={clsx('h-1.5 w-1.5 rounded-full', opt.tone)} />
                      ) : null}
                      {opt.label}
                    </span>
                    {selected ? <Check className="h-3.5 w-3.5 text-accent" /> : null}
                  </button>
                )
              })}
            </div>
          </>,
          document.body,
        )}
    </>
  )
}