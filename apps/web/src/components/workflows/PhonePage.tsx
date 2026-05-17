/**
 * PhonePage.tsx — Outbound + Inbound AI phone agents.
 *
 * Two columns:
 *   • Left: today's call activity feed (4 calls — outbound recall,
 *     inbound new patient, after-hours emergency escalation, and a
 *     declined cancellation recovery). Click any call to load it into
 *     the player.
 *   • Right: live transcript player. Pressing Play streams the
 *     transcript line-by-line at the cadence captured in the data,
 *     so the call replays in real time. Post-call actions appear once
 *     playback finishes.
 *
 * Why a player? Phone agent demos always feel like marketing slides
 * because nobody can actually hear what the AI is doing. This shows
 * the conversation, the timing, the escalation logic, and what gets
 * written back to the source systems — without needing actual voice.
 */

import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  ArrowUpRight,
  Clock,
  ShieldAlert,
} from 'lucide-react'
import { Button, Card, SourceBadge, Skeleton, SkeletonCard, SkeletonRow } from '../primitives'
import { cx } from '@/lib/util'
import { DentaMark } from '../DentaMark'
import { formatCurrency } from '@/lib/format'
import { useAskDenta } from '@/lib/useAskDenta'
import { api } from '@/lib/api/client'

type CallOutcome = 'scheduled' | 'callback' | 'escalated' | 'declined' | 'no-answer'

interface TranscriptLine {
  speaker: 'agent' | 'patient'
  text: string
  delaySec?: number
}

interface PhoneCall {
  id: string
  direction: 'outbound' | 'inbound'
  patientDisplay: string
  reason: string
  outcome: CallOutcome
  occurredAt: string
  durationSec: number
  transcript: TranscriptLine[]
  postCallActions: string[]
  recoveredValue?: number
}

interface PhoneTodayStats {
  outboundDialed: number
  outboundConnected: number
  outboundScheduled: number
  inboundAnswered: number
  inboundScheduled: number
  escalatedToHuman: number
  estRecoveredProduction: number
}

const OUTCOME_LABEL: Record<CallOutcome, string> = {
  scheduled: 'Scheduled',
  callback: 'Callback set',
  escalated: 'Escalated to provider',
  declined: 'Declined',
  'no-answer': 'No answer',
}

const OUTCOME_COLOR: Record<CallOutcome, string> = {
  scheduled: 'var(--color-positive)',
  callback: 'var(--color-warning)',
  escalated: 'var(--color-negative)',
  declined: 'var(--color-ink-muted)',
  'no-answer': 'var(--color-ink-muted)',
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function PhonePage() {
  const { ask } = useAskDenta()

  const { data: phoneCalls = [], isLoading: loadingCalls } = useQuery({
    queryKey: ['phone-calls-today'],
    queryFn: () => api.get<PhoneCall[]>('/phone/calls/today'),
  })

  const phoneTodayStats: PhoneTodayStats = {
    outboundDialed: phoneCalls.filter(c => c.direction === 'outbound').length,
    outboundConnected: phoneCalls.filter(c => c.direction === 'outbound' && c.outcome !== 'no-answer').length,
    outboundScheduled: phoneCalls.filter(c => c.direction === 'outbound' && c.outcome === 'scheduled').length,
    inboundAnswered: phoneCalls.filter(c => c.direction === 'inbound').length,
    inboundScheduled: phoneCalls.filter(c => c.direction === 'inbound' && c.outcome === 'scheduled').length,
    escalatedToHuman: phoneCalls.filter(c => c.outcome === 'escalated').length,
    estRecoveredProduction: phoneCalls.reduce((s, c) => s + (c.recoveredValue ?? 0), 0),
  }

  const [selected, setSelected] = useState<PhoneCall | null>(null)
  // Auto-select first call when data arrives
  useEffect(() => {
    if (!selected && phoneCalls.length > 0) {
      setSelected(phoneCalls[0])
    }
  }, [selected, phoneCalls])

  const [playing, setPlaying] = useState(false)
  const [shownCount, setShownCount] = useState(0)
  const timerRef = useRef<number | null>(null)

  // When the user changes calls, reset playback
  useEffect(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setShownCount(0)
    setPlaying(false)
  }, [selected?.id])

  // Schedule the next line if playing
  useEffect(() => {
    if (!playing || !selected) return
    if (shownCount >= selected.transcript.length) {
      setPlaying(false)
      return
    }
    const next = selected.transcript[shownCount]
    const delayMs = Math.max(150, (next.delaySec ?? 0.8) * 1000)
    timerRef.current = window.setTimeout(() => {
      setShownCount(c => c + 1)
    }, delayMs)
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [playing, shownCount, selected])

  const onPlay = () => {
    if (!selected) return
    if (shownCount >= selected.transcript.length) setShownCount(0)
    setPlaying(true)
  }
  const onPause = () => setPlaying(false)
  const onReset = () => {
    setPlaying(false)
    setShownCount(0)
  }

  const finished = selected ? shownCount >= selected.transcript.length : false

  if (loadingCalls || !selected) {
    return (
      <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
        <div className="flex items-baseline justify-between mb-2">
          <div className="space-y-1.5">
            <Skeleton width={80} height={22} />
            <Skeleton width={220} height={12} />
          </div>
        </div>
        <div className="grid grid-cols-4 gap-3">
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1">
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </div>
          <div className="col-span-2">
            <SkeletonCard lines={6} />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-3">
      {/* Header */}
      <div className="flex items-baseline justify-between mb-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display font-semibold text-[22px] text-[var(--color-ink)] tracking-[-0.015em]">
              Phone
            </h1>
            <span className="text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-[4px] bg-[var(--color-brand-wash)] text-[var(--color-brand)] font-medium">
              Voice workflow · Active
            </span>
          </div>
          <p className="text-[12.5px] text-[var(--color-ink-muted)] mt-0.5">
            Outbound recall and cancellation recovery · Inbound booking and triage · After-hours coverage
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="default"
            onClick={() =>
              ask('Review phone workflow performance and escalation safety.', {
                workflow: 'phone',
              })
            }
          >
            <DentaMark variant="agent" size={11} />
            Ask Denta
          </Button>
          <SourceBadge source="Dentrix" />
          <SourceBadge source="QuickBooks" />
        </div>
      </div>

      {/* Today's stats */}
      <div className="grid grid-cols-5 gap-3">
        <PhoneStat label="Outbound dialed" value={phoneTodayStats.outboundDialed} caption="recall + recovery" />
        <PhoneStat label="Outbound connected" value={phoneTodayStats.outboundConnected} caption={`${Math.round((phoneTodayStats.outboundConnected / phoneTodayStats.outboundDialed) * 100)}% reach rate`} />
        <PhoneStat label="Inbound answered" value={phoneTodayStats.inboundAnswered} caption="incl. after hours" />
        <PhoneStat label="Booked from calls" value={phoneTodayStats.outboundScheduled + phoneTodayStats.inboundScheduled} caption={formatCurrency(phoneTodayStats.estRecoveredProduction) + ' est.'} tone="positive" />
        <PhoneStat label="Escalated" value={phoneTodayStats.escalatedToHuman} caption="emergency / billing" tone="warning" />
      </div>

      {/* Phone workflow rules */}
      <div className="rounded-[10px] border border-[var(--color-hairline)] bg-[var(--color-surface)] overflow-hidden" style={{ boxShadow: 'var(--shadow-xs)' }}>
        <div className="px-4 py-3 hairline-b flex items-center gap-2.5 bg-[var(--color-canvas)]">
          <div className="w-7 h-7 rounded-[7px] bg-[var(--color-ink)] flex items-center justify-center flex-shrink-0">
            <DentaMark variant="agent" size={13} className="text-white" />
          </div>
          <div className="flex-1">
            <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-tertiary)] font-semibold">Call handling rules</span>
            <p className="text-[13px] font-semibold text-[var(--color-ink)]">Call routing and write-back</p>
          </div>
          <span className="text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-[4px] bg-[var(--color-positive-wash)] text-[var(--color-positive)] font-medium">Rules active</span>
        </div>
        <div className="grid grid-cols-4 divide-x divide-[var(--color-hairline)]">
          {[
            {
              color: 'text-[var(--color-brand)]',
              step: '① Outbound',
              title: 'Works your overdue recall list every morning',
              desc: 'Pulls patients 5+ months since last hygiene from Dentrix, checks Cigna/Delta benefit balances, then calls — mentioning their remaining benefits by name.',
            },
            {
              color: 'text-[var(--color-ink)]',
              step: '② Inbound',
              title: 'Answers 24/7, books while the office sleeps',
              desc: 'Handles new patient calls, verifies insurance live, offers available slots from Dentrix, and creates the appointment. James Cole booked last night at 6:47 PM.',
            },
            {
              color: 'text-[var(--color-negative)]',
              step: '③ Escalates',
              title: 'Never guesses on dental emergencies',
              desc: 'Pain 7+/10 = agent stops, pages the on-call provider, and promises a callback in 30 min. It does not attempt to triage or schedule. This is a hard rule.',
            },
            {
              color: 'text-[var(--color-positive)]',
              step: '④ Writes back',
              title: 'Updates Dentrix automatically after each call',
              desc: 'New appointments, patient records, eligibility checks all go into Dentrix. Patient communications (texts, forms) are queued for your approval before sending.',
            },
          ].map(({ color, step, title, desc }, i) => (
            <div key={i} className="p-4">
              <span className={`text-[10px] uppercase tracking-[0.08em] font-semibold ${color}`}>{step}</span>
              <p className="text-[12.5px] font-semibold text-[var(--color-ink)] leading-snug mb-1 mt-1">{title}</p>
              <p className="text-[11.5px] text-[var(--color-ink-muted)] leading-[1.5]">{desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Two-column workspace */}
      <div className="grid grid-cols-3 gap-3">
        {/* Call feed */}
        <div className="col-span-1">
          <Card padding="none" className="overflow-hidden">
            <div className="px-4 py-2.5 hairline-b">
              <h3 className="text-[13px] font-medium">Today's calls</h3>
              <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
                Click a call to load the transcript
              </p>
            </div>
            <div className="divide-y divide-[var(--color-hairline)]">
              {phoneCalls.map(c => (
                <button
                  key={c.id}
                  onClick={() => setSelected(c)}
                  className={cx(
                    'w-full text-left px-4 py-3 transition-colors hover:bg-[var(--color-canvas)]',
                    selected.id === c.id && 'bg-[var(--color-canvas)]'
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className="w-7 h-7 rounded-[6px] flex items-center justify-center flex-shrink-0 mt-0.5"
                      style={{
                        background:
                          c.direction === 'outbound'
                            ? 'var(--color-brand-wash)'
                            : 'var(--color-positive-wash)',
                        color:
                          c.direction === 'outbound'
                            ? 'var(--color-brand)'
                            : 'var(--color-positive)',
                      }}
                    >
                      {c.direction === 'outbound' ? (
                        <PhoneOutgoing className="w-3.5 h-3.5" strokeWidth={2} />
                      ) : (
                        <PhoneIncoming className="w-3.5 h-3.5" strokeWidth={2} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[12.5px] font-medium text-[var(--color-ink)] truncate">
                          {c.patientDisplay}
                        </span>
                        <span
                          className="text-[10px] uppercase tracking-[0.05em] font-medium ml-auto flex-shrink-0"
                          style={{ color: OUTCOME_COLOR[c.outcome] }}
                        >
                          {OUTCOME_LABEL[c.outcome]}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[var(--color-ink-muted)] mt-0.5 leading-snug">
                        {c.reason}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-[10.5px] text-[var(--color-ink-tertiary)] tabular">
                        <Clock className="w-2.5 h-2.5" strokeWidth={2} />
                        <span>{c.occurredAt}</span>
                        <span>·</span>
                        <span>{formatDuration(c.durationSec)}</span>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </Card>
        </div>

        {/* Transcript player */}
        <div className="col-span-2 space-y-3">
          <Card padding="none" className="overflow-hidden">
            <div className="px-4 py-3 hairline-b flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-[6px] flex items-center justify-center flex-shrink-0"
                  style={{
                    background:
                      selected.direction === 'outbound'
                        ? 'var(--color-brand-wash)'
                        : 'var(--color-positive-wash)',
                    color:
                      selected.direction === 'outbound'
                        ? 'var(--color-brand)'
                        : 'var(--color-positive)',
                  }}
                >
                  <Phone className="w-4 h-4" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[var(--color-ink)]">
                    {selected.direction === 'outbound' ? 'Outbound' : 'Inbound'} ·{' '}
                    {selected.patientDisplay}
                  </div>
                  <div className="text-[11.5px] text-[var(--color-ink-tertiary)] mt-0.5">
                    {selected.reason} · {selected.occurredAt} · {formatDuration(selected.durationSec)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={onReset}
                  className="w-7 h-7 rounded-[5px] flex items-center justify-center text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
                  aria-label="Reset"
                  title="Reset"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
                </button>
                {playing ? (
                  <button
                    onClick={onPause}
                    className="flex items-center gap-1.5 h-7 px-3 rounded-[6px] bg-[var(--color-ink)] text-white"
                  >
                    <Pause className="w-3 h-3" strokeWidth={2.5} fill="currentColor" />
                    Pause
                  </button>
                ) : (
                  <button
                    onClick={onPlay}
                    className="flex items-center gap-1.5 h-7 px-3 rounded-[6px] bg-[var(--color-ink)] text-white"
                  >
                    <Play className="w-3 h-3" strokeWidth={2.5} fill="currentColor" />
                    {finished ? 'Replay' : shownCount > 0 ? 'Resume' : 'Play call'}
                  </button>
                )}
              </div>
            </div>

            {/* Progress */}
            <div className="px-4 pt-2">
              <div className="h-[3px] rounded-full bg-[var(--color-hairline)] overflow-hidden">
                <div
                  className="h-full bg-[var(--color-ink)] transition-all duration-300"
                  style={{
                    width:
                      (Math.min(shownCount, selected.transcript.length) /
                        selected.transcript.length) *
                        100 +
                      '%',
                  }}
                />
              </div>
              <div className="flex items-center justify-between mt-1.5 text-[10.5px] text-[var(--color-ink-tertiary)] tabular">
                <span>
                  {shownCount} / {selected.transcript.length} lines
                </span>
                <span>
                  {selected.direction === 'outbound' ? 'Voice agent · Jasmine' : 'Voice agent · virtual receptionist'}
                </span>
              </div>
            </div>

            {/* Transcript */}
            <div className="px-4 py-3 max-h-[420px] overflow-y-auto">
              <div className="space-y-2">
                {selected.transcript.slice(0, shownCount).map((line, i) => (
                  <TranscriptLine key={i} speaker={line.speaker} text={line.text} />
                ))}
                {playing && shownCount < selected.transcript.length && (
                  <TypingDots speaker={selected.transcript[shownCount].speaker} />
                )}
                {shownCount === 0 && !playing && (
                  <div className="text-center py-12 text-[12px] text-[var(--color-ink-tertiary)]">
                    Press Play to replay this call line by line.
                  </div>
                )}
              </div>
            </div>
          </Card>

          {/* Post-call actions — appear once playback completes */}
          {finished && (
            <Card padding="none" className="overflow-hidden anim-fade-in">
              <div className="px-4 py-2.5 hairline-b flex items-center justify-between">
                <div>
                  <h3 className="text-[13px] font-medium flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-positive)]" strokeWidth={2} />
                    Post-call actions
                  </h3>
                  <p className="text-[11px] text-[var(--color-ink-tertiary)] mt-0.5">
                    Written back to source systems · communications still require approval
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <SourceBadge source="Dentrix" />
                </div>
              </div>
              <ul className="divide-y divide-[var(--color-hairline)]">
                {selected.postCallActions.map((action, i) => (
                  <li key={i} className="px-4 py-2 flex items-start gap-2 text-[12.5px]">
                    <CheckCircle2
                      className="w-3 h-3 text-[var(--color-positive)] flex-shrink-0 mt-[3px]"
                      strokeWidth={2}
                    />
                    <span className="text-[var(--color-ink)] leading-snug">{action}</span>
                  </li>
                ))}
              </ul>
              {selected.recoveredValue && (
                <div className="px-4 py-2.5 hairline-t bg-[var(--color-canvas)] flex items-center justify-between">
                  <span className="text-[12px] text-[var(--color-ink-muted)]">
                    Estimated production captured
                  </span>
                  <span className="font-display font-semibold text-[14px] tabular text-[var(--color-positive)]">
                    {formatCurrency(selected.recoveredValue)}
                  </span>
                </div>
              )}
              {selected.outcome === 'escalated' && (
                <div className="px-4 py-2.5 hairline-t bg-[var(--color-negative-wash)] flex items-start gap-2">
                  <ShieldAlert
                    className="w-3.5 h-3.5 text-[var(--color-negative)] flex-shrink-0 mt-0.5"
                    strokeWidth={2}
                  />
                  <p className="text-[11.5px] text-[var(--color-ink)] leading-snug">
                    Severe-pain triage policy: voice agent does not attempt to schedule. The on-call
                    provider is paged automatically. The patient is told to expect a callback within 30 minutes.
                  </p>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      {/* Approval policy */}
      <div className="p-3 rounded-[8px] bg-[var(--color-canvas)] border border-[var(--color-hairline)] flex items-start gap-2.5">
        <ArrowUpRight className="w-3.5 h-3.5 text-[var(--color-ink-muted)] flex-shrink-0 mt-0.5" strokeWidth={2} />
        <p className="text-[12px] text-[var(--color-ink-muted)] leading-snug">
          Schedule changes and patient communications require approval. Emergency calls escalate to the on-call provider instead of being handled by automation.
        </p>
      </div>
    </div>
  )
}

function TranscriptLine({ speaker, text }: { speaker: 'agent' | 'patient'; text: string }) {
  const isAgent = speaker === 'agent'
  return (
    <div className={cx('flex gap-2', isAgent ? 'justify-start' : 'justify-end')}>
      {isAgent && (
        <div className="w-6 h-6 rounded-full bg-[var(--color-ink)] flex items-center justify-center flex-shrink-0 mt-0.5">
          <DentaMark variant="logo" size={11} className="text-white" />
        </div>
      )}
      <div
        className={cx(
          'max-w-[78%] rounded-[10px] px-3 py-2 text-[12.5px] leading-[1.5] anim-fade-in',
          isAgent
            ? 'bg-[var(--color-agent-bubble)] text-[var(--color-ink)]'
            : 'bg-[var(--color-ink)] text-white'
        )}
      >
        <div
          className={cx(
            'text-[10px] uppercase tracking-[0.06em] font-medium mb-0.5',
            isAgent ? 'text-[var(--color-ink-tertiary)]' : 'text-[#FFFFFFB3]'
          )}
        >
          {isAgent ? 'Voice agent' : 'Patient'}
        </div>
        {text}
      </div>
      {!isAgent && (
        <div className="w-6 h-6 rounded-full bg-[var(--color-ink-muted)] text-white flex items-center justify-center flex-shrink-0 mt-0.5 text-[9px] font-semibold">
          P
        </div>
      )}
    </div>
  )
}

function TypingDots({ speaker }: { speaker: 'agent' | 'patient' }) {
  const isAgent = speaker === 'agent'
  return (
    <div className={cx('flex gap-2', isAgent ? 'justify-start' : 'justify-end')}>
      {isAgent && (
        <div className="w-6 h-6 rounded-full bg-[var(--color-ink)] flex items-center justify-center flex-shrink-0 mt-0.5">
          <DentaMark variant="logo" size={11} className="text-white" />
        </div>
      )}
      <div
        className={cx(
          'rounded-[10px] px-3 py-2.5',
          isAgent
            ? 'bg-[var(--color-agent-bubble)]'
            : 'bg-[var(--color-ink)]'
        )}
      >
        <div className="flex items-center gap-1">
          {[0, 1, 2].map(i => (
            <span
              key={i}
              className={cx(
                'w-1.5 h-1.5 rounded-full anim-pulse-dot',
                isAgent ? 'bg-[var(--color-ink-muted)]' : 'bg-[var(--color-canvas)]'
              )}
              style={{ animationDelay: `${i * 0.18}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function PhoneStat({
  label,
  value,
  caption,
  tone = 'neutral',
}: {
  label: string
  value: number
  caption: string
  tone?: 'neutral' | 'positive' | 'warning'
}) {
  const color = {
    neutral: 'text-[var(--color-ink-muted)]',
    positive: 'text-[var(--color-positive)]',
    warning: 'text-[var(--color-warning)]',
  }[tone]
  return (
    <div
      className="p-3.5 rounded-[10px] bg-[var(--color-surface)] border border-[var(--color-hairline)]"
      style={{ boxShadow: 'var(--shadow-xs)' }}
    >
      <div className={cx('text-[10.5px] uppercase tracking-[0.06em] font-medium', color)}>
        {label}
      </div>
      <div className="font-display font-semibold text-[22px] text-[var(--color-ink)] tabular mt-1 leading-tight">
        {value}
      </div>
      <div className="text-[10.5px] text-[var(--color-ink-tertiary)] mt-0.5 leading-snug">
        {caption}
      </div>
    </div>
  )
}
