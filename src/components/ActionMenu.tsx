import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import type { ReactNode } from 'react'

/* ============================================================================
 * ACTION MENU — global, portal-based dropdown.
 * ----------------------------------------------------------------------------
 * Rendered via createPortal into document.body so it is NEVER clipped by a
 * parent card, table wrapper (overflow-x-auto), or scroll container. Positions
 * itself relative to the trigger with viewport-boundary awareness (flips up
 * near the bottom, clamps horizontally), and repositions on scroll/resize.
 * ========================================================================== */

export interface ActionItem {
  label: string
  icon?: ReactNode
  tone?: 'default' | 'danger'
  onClick: () => void
}

// Consistent overlay z-index hierarchy (dropdowns above content, below modals).
export const Z = {
  overlay: 60,
  dropdown: 70,
  modal: 80,
  toast: 90,
} as const

const MENU_WIDTH = 176 // matches w-44
const GAP = 6
const MARGIN = 8

// Global coordinator so only one action menu is open at a time across the app.
let activeCloser: (() => void) | null = null
function claimExclusive(closer: () => void) {
  if (activeCloser && activeCloser !== closer) activeCloser()
  activeCloser = closer
}
function releaseExclusive(closer: () => void) {
  if (activeCloser === closer) activeCloser = null
}

export function RowActionMenu({
  actions,
  ariaLabel = 'Actions',
}: {
  actions: ActionItem[]
  ariaLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ top: 0, left: 0, ready: false })

  // Enforce single-open: opening this menu closes any other; register closer.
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
    // Measure the real menu height. While the menu is still hidden via
    // display:none the ref exists but offsetHeight is 0, so we fall back to a
    // close estimate for the first pass; the post-paint effect re-measures with
    // the true height and corrects any flip decision.
    const menuHeight = menuRef.current?.offsetHeight || actions.length * 36 + 8
    const vh = window.innerHeight
    const vw = window.innerWidth

    // Vertical: prefer below; flip above if it would overflow the bottom.
    let top = rect.bottom + GAP
    if (top + menuHeight > vh - MARGIN) {
      const above = rect.top - GAP - menuHeight
      top = above >= MARGIN ? above : Math.max(MARGIN, vh - menuHeight - MARGIN)
    }
    // Horizontal: align right edge to trigger, clamp within viewport.
    let left = rect.right - MENU_WIDTH
    left = Math.min(Math.max(MARGIN, left), vw - MENU_WIDTH - MARGIN)

    setPos((prev) =>
      prev.top === top && prev.left === left && prev.ready
        ? prev
        : { top, left, ready: true },
    )
  }, [actions.length])

  useLayoutEffect(() => {
    if (open) reposition()
    else setPos((p) => (p.ready ? { ...p, ready: false } : p))
  }, [open, reposition])

  // Re-measure once the menu has painted so the flip decision uses the real
  // height (not the estimate) — covers menus whose height differs from the
  // per-item fallback (wrapping labels, dividers, etc.).
  useEffect(() => {
    if (open) reposition()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, actions.length])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
        return
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      const items = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
      if (!items || items.length === 0) return
      e.preventDefault()
      const current = document.activeElement as HTMLElement
      const idx = Array.prototype.indexOf.call(items, current)
      const next =
        e.key === 'ArrowDown'
          ? (idx + 1) % items.length
          : (idx <= 0 ? items.length - 1 : idx - 1)
      items[next].focus()
    }
    // Capture scroll from any ancestor (scroll container, not just window) so a
    // menu tracks its trigger inside overflow-x-auto tables and paginated lists.
    const onMove = () => reposition()
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    // Pointer-down outside the trigger/menu closes (the full-screen overlay also
    // handles click, but pointerdown avoids the click-through race on touch).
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

  return (
    <>
      <button
        ref={triggerRef}
        onClick={() => setOpen((v) => !v)}
        className="focus-ring rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-raised hover:text-ink"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className="text-lg leading-none">⋯</span>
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
                'fixed w-44 animate-slide-up overflow-hidden rounded-xl border border-line/70 bg-surface-raised p-1 shadow-pop',
                !pos.ready && 'invisible',
              )}
              style={{ top: pos.top, left: pos.left, zIndex: Z.dropdown }}
            >
              {actions.map((action, i) => (
                <button
                  key={i}
                  role="menuitem"
                  onClick={() => {
                    action.onClick()
                    setOpen(false)
                  }}
                  className={clsx(
                    'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                    action.tone === 'danger'
                      ? 'text-danger hover:bg-danger/10'
                      : 'text-ink-muted hover:bg-surface hover:text-ink',
                  )}
                >
                  {action.icon}
                  {action.label}
                </button>
              ))}
            </div>
          </>,
          document.body,
        )}
    </>
  )
}