/**
 * AgentText.tsx — plain-text agent message bubble.
 * Shows a progress strip while streaming, sources chips underneath when done.
 */

import type { AgentTextMessage } from '@/lib/types'
import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Circle, Loader2, ShieldCheck, Volume2, XCircle } from 'lucide-react'
import { AgentBubble } from './Bubble'
import { ProgressStrip, SourceBadge } from '../primitives'
import { cx } from '@/lib/util'
import { synthesizeSarvamSpeech } from '@/lib/sarvam'

export function AgentText({ message }: { message: AgentTextMessage }) {
  const [voiceState, setVoiceState] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle')
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  const steps =
    message.text.length === 0
      ? ['Reading Dentrix', 'Joining QuickBooks', 'Computing']
      : []
  const completedSteps = message.activity?.filter(step => step.status === 'done' || step.status === 'gated').length ?? 0
  const totalSteps = message.activity?.length ?? 0
  const progressPct = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0

  useEffect(() => {
    return () => {
      audioRef.current?.pause()
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
    }
  }, [])

  const onSpeak = async () => {
    if (!message.text.trim() || voiceState === 'loading') return
    if (voiceState === 'playing') {
      audioRef.current?.pause()
      audioRef.current && (audioRef.current.currentTime = 0)
      setVoiceState('idle')
      return
    }

    setVoiceState('loading')
    try {
      if (!audioUrlRef.current) {
        audioUrlRef.current = await synthesizeSarvamSpeech(message.text)
      }
      const audio = new Audio(audioUrlRef.current)
      audioRef.current = audio
      audio.onended = () => setVoiceState('idle')
      audio.onerror = () => setVoiceState('error')
      await audio.play()
      setVoiceState('playing')
    } catch {
      setVoiceState('error')
    }
  }

  if (!message.text && message.streaming && !message.activity?.length) {
    return (
      <AgentBubble variant="chat">
        <div className="py-1">
          <ProgressStrip steps={steps} />
        </div>
      </AgentBubble>
    )
  }

  return (
    <AgentBubble variant="chat">
      {message.activity && message.activity.length > 0 && (
        <div className="mb-3 rounded-[8px] border border-[color:rgb(14_17_22_/_0.07)] bg-[var(--color-surface)] overflow-hidden">
          <div className="px-3 py-2 hairline-b">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-[10.5px] uppercase tracking-[0.08em] text-[var(--color-ink-tertiary)] font-semibold">
                  Live agent run
                </span>
                <p className="text-[12px] font-medium text-[var(--color-ink)] leading-snug mt-0.5">
                  {message.runTitle ?? 'Practice workflow'}
                </p>
                <p className="text-[11px] text-[var(--color-ink-tertiary)] leading-snug mt-0.5">
                  See what data it used, what work it did, and whether anything needs human approval.
                </p>
              </div>
              <span className="text-[10.5px] text-[var(--color-ink-tertiary)] tabular flex-shrink-0">
                {message.streaming ? `${completedSteps}/${totalSteps} running` : `${completedSteps}/${totalSteps} complete`}
              </span>
            </div>
            <div className="mt-2 h-1 rounded-full bg-[var(--color-hairline)] overflow-hidden">
              <div
                className="h-full bg-[var(--color-ink)] transition-all duration-500 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          <div className="divide-y divide-[var(--color-hairline)]">
            {message.activity.map(step => (
              <div key={step.id} className="px-3 py-2 flex items-start gap-2">
                <ActivityIcon status={step.status} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-medium text-[var(--color-ink)] truncate">
                      {step.label}
                    </span>
                    {step.source && (
                      <span className="text-[9.5px] uppercase tracking-[0.06em] text-[var(--color-ink-tertiary)] border border-[var(--color-hairline)] rounded-[4px] px-1 py-0.5 bg-[var(--color-canvas)] flex-shrink-0">
                        {step.source}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--color-ink-tertiary)] leading-snug mt-0.5">
                    {step.detail}
                  </p>
                  {step.status === 'gated' && (
                    <p className="text-[10.5px] text-[var(--color-warning)] leading-snug mt-1">
                      Review required. Nothing leaves the app until a person approves it.
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {message.text ? (
        <div className="whitespace-pre-wrap">{message.text}</div>
      ) : (
        message.streaming && (
          <div className="flex items-center gap-2 text-[13px] text-[var(--color-ink-muted)]">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--color-ink-muted)] animate-pulse" />
            Building the answer from the completed workflow run…
          </div>
        )
      )}
      {message.sources && message.sources.length > 0 && !message.streaming && (
        <div className="flex items-center gap-1.5 mt-2 pt-2 border-t border-[color:rgb(14_17_22_/_0.06)]">
          {message.sources.map(s => (
            <SourceBadge key={s} source={s} />
          ))}
          <button
            onClick={onSpeak}
            disabled={!message.text.trim() || voiceState === 'loading'}
            className="ml-auto h-6 px-2 rounded-[5px] border border-[var(--color-hairline)] text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:border-[var(--color-ink)] disabled:opacity-40 inline-flex items-center gap-1.5"
            aria-label={voiceState === 'playing' ? 'Stop spoken answer' : 'Read answer aloud'}
            title="Read answer aloud"
          >
            {voiceState === 'loading' ? (
              <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2.2} />
            ) : (
              <Volume2 className="w-3 h-3" strokeWidth={2.2} />
            )}
            {voiceState === 'playing' ? 'Stop' : voiceState === 'error' ? 'Retry voice' : 'Voice'}
          </button>
        </div>
      )}
    </AgentBubble>
  )
}

function ActivityIcon({ status }: { status: NonNullable<AgentTextMessage['activity']>[number]['status'] }) {
  const cls = 'w-3.5 h-3.5 flex-shrink-0 mt-[2px]'
  if (status === 'done') {
    return <CheckCircle2 className={cx(cls, 'text-[var(--color-positive)]')} strokeWidth={2.4} />
  }
  if (status === 'running') {
    return <Loader2 className={cx(cls, 'text-[var(--color-brand)] animate-spin')} strokeWidth={2.4} />
  }
  if (status === 'gated') {
    return <ShieldCheck className={cx(cls, 'text-[var(--color-warning)]')} strokeWidth={2.4} />
  }
  if (status === 'blocked') {
    return <XCircle className={cx(cls, 'text-[var(--color-negative)]')} strokeWidth={2.4} />
  }
  return <Circle className={cx(cls, 'text-[var(--color-ink-tertiary)]')} strokeWidth={2.2} />
}
