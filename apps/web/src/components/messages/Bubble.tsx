/**
 * Bubble.tsx — message bubble wrappers.
 * Agent: left-aligned, quiet warm-gray wash. User: right-aligned, ink-black.
 */

import type { ReactNode } from 'react'
import { cx } from '@/lib/util'
import { DentaMark } from '../DentaMark'

export function AgentBubble({
  children,
  variant = 'chat',
  className,
}: {
  children: ReactNode
  variant?: 'chat' | 'rich' | 'proactive'
  className?: string
}) {
  return (
    <div className={cx('flex gap-3 anim-fade-in', className)}>
      <div
        className={cx(
          'flex-shrink-0 mt-1 w-6 h-6 rounded-full flex items-center justify-center',
          variant === 'proactive'
            ? 'bg-[var(--color-warning-wash)] text-[var(--color-warning)]'
            : 'bg-[var(--color-ink)] text-white'
        )}
        aria-hidden="true"
      >
        <DentaMark variant="logo" size={12} />
      </div>
      <div
        className={cx(
          'flex-1 min-w-0',
          variant === 'chat' &&
            'bg-[var(--color-agent-bubble)] rounded-[10px] px-4 py-3 text-[14px] text-[var(--color-ink)] leading-[1.55]',
          variant === 'rich' && 'space-y-3',
          variant === 'proactive' &&
            'bg-[var(--color-warning-wash)] rounded-[10px] px-4 py-3 text-[14px] text-[var(--color-ink)] leading-[1.55] border border-[color:rgb(182_118_29_/_0.18)]'
        )}
      >
        {children}
      </div>
    </div>
  )
}

export function UserBubble({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-end anim-fade-in">
      <div className="max-w-[70%] bg-[var(--color-user-bubble)] text-white rounded-[10px] px-4 py-2.5 text-[14px] leading-[1.5]">
        {children}
      </div>
    </div>
  )
}
