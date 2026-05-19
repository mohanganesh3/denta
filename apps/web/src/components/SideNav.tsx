/**
 * SideNav.tsx — navigation with icon + label.
 *
 * Each page demonstrates one of Jack's roadmap items end-to-end:
 *   Overview     — analytics dashboard
 *   Claims       — automatically posting insurance claims
 *   Schedule     — automated scheduling (cancellation → waitlist)
 *   Phone        — outbound + inbound AI phone agents
 *   Payroll      — automated payroll cross-source
 *   Inventory    — inventory management
 *   Reports      — accounting-ready reports (monthly close)
 */

import {
  LayoutDashboard,
  FileText,
  Calendar,
  Phone,
  DollarSign,
  Package,
  BarChart3,
  type LucideIcon,
} from 'lucide-react'
import { useStore, type PageId } from '@/lib/store'
import { cx } from '@/lib/util'

interface NavItem {
  id: PageId
  label: string
  sublabel: string
  icon: LucideIcon
  isLive?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview',  label: 'Overview',   sublabel: 'Dashboard',     icon: LayoutDashboard, isLive: true },
  { id: 'claims',    label: 'Claims',     sublabel: 'Auto-posting',  icon: FileText,   isLive: true },
  { id: 'schedule',  label: 'Schedule',   sublabel: 'Cancellations', icon: Calendar,   isLive: true },
  { id: 'phone',     label: 'Phone',      sublabel: 'Voice ops',     icon: Phone,      isLive: true },
  { id: 'payroll',   label: 'Payroll',    sublabel: 'Cross-source',  icon: DollarSign, isLive: true },
  { id: 'inventory', label: 'Inventory',  sublabel: 'Par levels',    icon: Package     },
  { id: 'reports',   label: 'Reports',    sublabel: 'Monthly close', icon: BarChart3,  isLive: true },
]

export function SideNav() {
  const { page, setPage } = useStore()

  return (
    <nav
      className="w-[72px] hairline-r bg-[var(--color-canvas)] flex flex-col items-center py-3 gap-0.5 flex-shrink-0"
      aria-label="Primary"
    >
      {NAV_ITEMS.map(item => {
        const Icon = item.icon
        const isCurrent = item.id === page
        return (
          <button
            key={item.id}
            onClick={() => setPage(item.id)}
            aria-label={item.label}
            aria-current={isCurrent ? 'page' : undefined}
            title={item.label}
            className={cx(
              'w-[60px] py-2 px-1 rounded-[8px] flex flex-col items-center gap-1 transition-colors relative group',
              isCurrent && 'bg-[var(--color-ink)] text-white',
              !isCurrent &&
                'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-surface)]'
            )}
          >
            {item.isLive && (
              <span
                className={cx(
                  'absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full',
                  isCurrent ? 'bg-white' : 'bg-[var(--color-positive)]'
                )}
                aria-hidden="true"
              />
            )}
            <Icon className="w-4 h-4" strokeWidth={2} />
            <span className={cx(
              'text-[9px] font-medium leading-none tracking-[0.02em]',
              isCurrent ? 'text-white' : 'text-[var(--color-ink-tertiary)]'
            )}>
              {item.label}
            </span>
          </button>
        )
      })}
    </nav>
  )
}
