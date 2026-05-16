/**
 * TopBar.tsx — primary product chrome.
 */

import { ChevronDown, Search } from 'lucide-react'
import { practice } from '@/data/practice'
import { useStore } from '@/lib/store'
import { DentaMark } from './DentaMark'

function DentaLogo() {
  return (
    <div className="w-6 h-6 rounded-[6px] bg-[var(--color-ink)] flex items-center justify-center flex-shrink-0">
      <DentaMark variant="logo" size={14} className="text-[#FAFAF7]" />
    </div>
  )
}

export function TopBar() {
  const { openChat, chatOpen, setChatContext } = useStore()

  const openPracticeChat = () => {
    setChatContext({
      id: 'global',
      title: 'Practice command center',
      subtitle: 'Ask about KPIs, claims, schedule, providers, payroll, inventory, or close.',
      sources: ['Dentrix', 'QuickBooks', 'Gusto'],
    })
    openChat()
  }

  return (
    <header className="flex items-center justify-between gap-3 px-5 h-14 bg-[var(--color-surface)] hairline-b flex-shrink-0">
      <div className="flex items-center gap-4 min-w-0">
        <div className="flex items-center gap-2">
          <DentaLogo />
          <span className="font-display font-semibold text-[16px] text-[var(--color-ink)] tracking-[-0.015em]">
            Denta
          </span>
        </div>

        <div className="h-5 w-px bg-[var(--color-hairline)]" />

        <button
          className="flex items-center gap-1.5 px-2 h-8 rounded-[6px] hover:bg-[var(--color-canvas)] transition-colors max-w-[190px]"
          aria-label="Switch practice"
        >
          <span className="text-[13px] font-medium text-[var(--color-ink)] truncate whitespace-nowrap">
            {practice.name}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-[var(--color-ink-tertiary)]" strokeWidth={2} />
        </button>

        <div className="h-5 w-px bg-[var(--color-hairline)]" />

        <button
          className="flex items-center gap-1.5 px-2 h-8 rounded-[6px] hover:bg-[var(--color-canvas)] transition-colors"
          aria-label="Change period"
        >
          <span className="text-[12.5px] text-[var(--color-ink-muted)]">
            {practice.reportingMonth}
          </span>
          <ChevronDown className="w-3 h-3 text-[var(--color-ink-tertiary)]" strokeWidth={2} />
        </button>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          onClick={openPracticeChat}
          aria-label="Search or ask"
          className="hidden md:flex items-center gap-2 h-8 px-2.5 rounded-[6px] border border-[var(--color-hairline)] hover:border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] transition-colors"
        >
          <Search className="w-3.5 h-3.5 text-[var(--color-ink-tertiary)]" strokeWidth={2} />
          <span className="text-[12px] text-[var(--color-ink-tertiary)] pr-5 whitespace-nowrap">Search or ask…</span>
          <span className="text-[10.5px] text-[var(--color-ink-tertiary)] tabular border border-[var(--color-hairline)] rounded-[4px] px-1 bg-[var(--color-surface)]">
            ⌘ K
          </span>
        </button>

        <button
          onClick={openPracticeChat}
          className="flex items-center gap-1.5 h-8 px-3 rounded-[6px] bg-[var(--color-ink)] text-white hover:bg-black transition-colors"
          aria-label="Open Ask Denta"
          aria-expanded={chatOpen}
        >
          <DentaMark variant="agent" size={14} className="text-white" />
          <span className="text-[12.5px] font-medium whitespace-nowrap">Ask Denta</span>
        </button>

        <div className="h-5 w-px bg-[var(--color-hairline)] mx-1" />

        <div
          className="w-7 h-7 rounded-full bg-[var(--color-ink-muted)] text-white flex items-center justify-center text-[11.5px] font-semibold"
          title="Practice owner"
          aria-label="Account"
        >
          SC
        </div>
      </div>
    </header>
  )
}
