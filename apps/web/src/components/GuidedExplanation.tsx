import { X, ArrowRight, Zap, Shield, Sparkles } from 'lucide-react'
import { Card, Button } from './primitives'

interface StepProps {
  icon: React.ReactNode
  title: string
  before: string
  after: string
}

function WorkflowStep({ icon, title, before, after }: StepProps) {
  return (
    <div className="p-4 rounded-[12px] border border-[var(--color-hairline)] bg-[var(--color-surface)]">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-8 h-8 rounded-[8px] bg-[var(--color-brand-wash)] text-[var(--color-brand)] flex items-center justify-center">
          {icon}
        </div>
        <h4 className="text-[14px] font-semibold text-[var(--color-ink)]">{title}</h4>
      </div>
      <div className="grid grid-cols-[1fr_24px_1fr] gap-3 items-start">
        <div className="space-y-1">
          <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--color-ink-tertiary)] font-bold">Traditional</span>
          <p className="text-[12px] text-[var(--color-ink-muted)] leading-relaxed">{before}</p>
        </div>
        <div className="flex items-center justify-center pt-6">
          <ArrowRight className="w-4 h-4 text-[var(--color-hairline-strong)]" />
        </div>
        <div className="space-y-1">
          <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--color-positive)] font-bold">The Denta Way</span>
          <p className="text-[12px] text-[var(--color-ink)] font-medium leading-relaxed">{after}</p>
        </div>
      </div>
    </div>
  )
}

export function GuidedExplanation({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-[rgba(10,12,16,0.4)] backdrop-blur-sm anim-fade-in-soft">
      <Card className="w-full max-w-[720px] max-h-[90vh] overflow-y-auto relative p-0">
        <button
          onClick={onClose}
          aria-label="Close explanation"
          className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-canvas)] z-10"
        >
          <X className="w-4 h-4" strokeWidth={2.2} />
        </button>

        <div className="p-8">
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--color-brand-wash)] text-[var(--color-brand)] text-[11px] font-semibold uppercase tracking-[0.05em] mb-4">
              <Sparkles className="w-3 h-3" />
              The Intelligence Layer
            </div>
            <h2 className="text-[28px] font-display font-semibold text-[var(--color-ink)] tracking-[-0.02em] leading-tight">
              From Manual Management to <br />
              <span className="text-[var(--color-brand)]">Autonomous Operations</span>
            </h2>
            <p className="mt-4 text-[15px] text-[var(--color-ink-muted)] leading-relaxed max-w-[540px]">
              Denta doesn't just show you data. It audits the practice, finds revenue leaks, drafts the operational work, and keeps risky actions behind review so your team stays in control.
            </p>
          </div>

          <div className="space-y-4">
            <WorkflowStep
              icon={<Shield className="w-4 h-4" />}
              title="Insurance Claims"
              before="Staff manually reviews EOBs, identifies denials, and drafts appeals one-by-one in their spare time."
              after="Denta autonomously detects denied claims, drafts expert appeal letters, and bundles them for your 30-second approval."
            />
            <WorkflowStep
              icon={<Zap className="w-4 h-4" />}
              title="Schedule Recovery"
              before="A cancellation happens. Staff calls the waitlist manually, playing phone tag for hours to fill the chair."
              after="Denta detects the gap, matches accepted treatment plans, and drafts SMS outreach for review before any patient message or booking change happens."
            />
            <WorkflowStep
              icon={<Zap className="w-4 h-4" />}
              title="Practice Intelligence"
              before="The owner spends Sunday night in spreadsheets trying to calculate provider production and AR aging."
              after="Denta audits Dentrix and QuickBooks daily. It proactively briefs you on the three most important actions for the morning."
            />
          </div>

          <div className="mt-8 pt-8 hairline-t flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="flex -space-x-2">
                {[1, 2, 3].map(i => (
                  <div key={i} className="w-8 h-8 rounded-full border-2 border-white bg-[var(--color-hairline)]" />
                ))}
              </div>
              <p className="text-[12px] text-[var(--color-ink-muted)]">
                Trusted by <span className="font-semibold text-[var(--color-ink)]">450+</span> practices nationwide.
              </p>
            </div>
            <Button onClick={onClose} variant="primary" className="h-10 px-6">
              Enter Command Center
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}
