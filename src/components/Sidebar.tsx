import { useState } from 'react'
import clsx from 'clsx'
import {
  LayoutDashboard,
  Truck,
  Container as ContainerIcon,
  Landmark,
  Receipt,
  Building2,
  BarChart3,
  Settings,
  PanelLeftClose,
  PanelLeft,
  Boxes,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export type Page =
  | 'executive'
  | 'delivery'
  | 'containers'
  | 'deposits'
  | 'overloading'
  | 'pud'
  | 'master'
  | 'analytics'
  | 'settings'

interface NavItem {
  page: Page
  label: string
  icon: LucideIcon
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Overview',
    items: [{ page: 'executive', label: 'Executive Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Operations',
    items: [
      { page: 'delivery', label: 'Truck Deliveries', icon: Truck },
      { page: 'containers', label: 'Containers', icon: ContainerIcon },
      { page: 'deposits', label: 'Factory Deposits', icon: Landmark },
      { page: 'overloading', label: 'Overloading', icon: Boxes },
      { page: 'pud', label: 'PUD Procurement', icon: Receipt },
    ],
  },
  {
    label: 'Insights',
    items: [
      { page: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
      { page: 'master', label: 'Master Data', icon: Building2 },
    ],
  },
  {
    label: 'System',
    items: [{ page: 'settings', label: 'Settings', icon: Settings }],
  },
]

export function Sidebar({
  page,
  onNavigate,
}: {
  page: Page
  onNavigate: (page: Page) => void
}) {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <aside
      className={clsx(
        'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-line/60 bg-base-soft/95 backdrop-blur transition-[width] duration-300',
        collapsed ? 'w-[76px]' : 'w-[264px]',
      )}
    >
      {/* Brand */}
      <div className="flex h-16 items-center gap-3 border-b border-line/60 px-4">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-sky text-base font-black shadow-glow">
          B
        </div>
        {!collapsed && (
          <div className="min-w-0 animate-fade-in">
            <p className="truncate font-display text-sm font-extrabold tracking-tight text-ink">
              BBM Operations
            </p>
            <p className="truncate text-[11px] text-ink-muted">Logistics Suite</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-widest text-ink-faint">
                {group.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = page === item.page
                const Icon = item.icon
                return (
                  <li key={item.page}>
                    <button
                      onClick={() => onNavigate(item.page)}
                      title={collapsed ? item.label : undefined}
                      className={clsx(
                        'focus-ring group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                        active
                          ? 'bg-accent/12 text-ink'
                          : 'text-ink-muted hover:bg-surface/70 hover:text-ink',
                      )}
                    >
                      {active && (
                        <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-accent" />
                      )}
                      <Icon
                        className={clsx(
                          'h-[18px] w-[18px] shrink-0 transition-colors',
                          active ? 'text-accent' : 'text-ink-faint group-hover:text-ink',
                        )}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Collapse toggle */}
      <button
        onClick={() => setCollapsed((v) => !v)}
        className="focus-ring flex h-14 items-center gap-3 border-t border-line/60 px-4 text-ink-muted transition-colors hover:text-ink"
      >
        {collapsed ? (
          <PanelLeft className="h-[18px] w-[18px]" />
        ) : (
          <>
            <PanelLeftClose className="h-[18px] w-[18px]" />
            <span className="text-xs font-medium">Collapse</span>
          </>
        )}
      </button>
    </aside>
  )
}