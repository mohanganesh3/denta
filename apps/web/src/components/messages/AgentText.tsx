/**
 * AgentText.tsx — plain-text agent message bubble.
 * Shows compact answer text, sources chips, and voice playback.
 */

import type { AgentTextMessage } from '@/lib/types'
import { useEffect, useRef, useState } from 'react'
import { Loader2, Volume2 } from 'lucide-react'
import { AgentBubble } from './Bubble'
import { SourceBadge } from '../primitives'
import { synthesizeSarvamSpeech } from '@/lib/sarvam'

import { useStore } from '@/lib/store'

export function AgentText({ message }: { message: AgentTextMessage }) {
  const { isSpeaking } = useStore()
  const [voiceState, setVoiceState] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle')
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)

  // Auto-speak when done streaming
  useEffect(() => {
    if (!message.streaming && message.text && isSpeaking && voiceState === 'idle') {
      onSpeak()
    }
  }, [message.streaming, message.text, isSpeaking])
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

  if (!message.text && message.streaming) {
    return (
      <AgentBubble variant="chat">
        <div className="flex items-center gap-2 py-1 text-[13px] text-[var(--color-ink-muted)]">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--color-ink-muted)] animate-pulse" />
          Checking practice data…
        </div>
      </AgentBubble>
    )
  }

  return (
    <AgentBubble variant="chat">
      {message.text ? (
        <div className="whitespace-pre-wrap">{formatAgentText(message.text)}</div>
      ) : (
        message.streaming && (
          <div className="flex items-center gap-2 text-[13px] text-[var(--color-ink-muted)]">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--color-ink-muted)] animate-pulse" />
            Checking practice data…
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

function formatAgentText(text: string): string {
  return text
    .replaceAll('**', '')
    .trim()
}
