/**
 * ChatInput.tsx — live Sarvam text and voice input.
 *
 * Submit delegates to the shared agent runner. This keeps typed chat,
 * dashboard Ask buttons, and workflow entry points on the same tool +
 * guardrail + streamed answer path.
 */

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowUp, Loader2, Mic, Square } from 'lucide-react'
import { useStore } from '@/lib/store'
import { runDentaAgent } from '@/lib/dentaAgent'
import { transcribeSarvamAudio } from '@/lib/sarvam'
import { cx } from '@/lib/util'

export function ChatInput() {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const mediaRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const { messages, addMessage, updateMessage, addApproval, setStreaming, setPhase, setThreadId, setIsSpeaking, setPage, resetIdleTimer, chatContext, sessionId } = useStore()

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'
  }, [value])

  useEffect(() => {
    return () => {
      if (mediaRef.current?.state === 'recording') mediaRef.current.stop()
      streamRef.current?.getTracks().forEach(track => track.stop())
    }
  }, [])

  const onSubmit = async () => {
    const text = value.trim()
    if (!text || busy || transcribing) return
    setError(null)
    setValue('')
    setBusy(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      await runDentaAgent({
        userText: text,
        history: messages,
        context: chatContext,
        sessionId: sessionId ?? undefined,
        callbacks: { addMessage, updateMessage, addApproval, setStreaming, setPhase, setThreadId, setPage: setPage as (p: string) => void, resetIdleTimer },
        signal: controller.signal,
      })
    } finally {
      setBusy(false)
      abortRef.current = null
    }
  }

  const onCancel = () => {
    abortRef.current?.abort()
  }

  const stopRecording = () => {
    const recorder = mediaRef.current
    if (recorder && recorder.state !== 'inactive') recorder.stop()
  }

  const onVoice = async () => {
    if (busy || transcribing) return
    if (recording) {
      stopRecording()
      return
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice input is not available in this browser.')
      return
    }

    setError(null)
    chunksRef.current = []

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm'
      const recorder = new MediaRecorder(stream, { mimeType })
      mediaRef.current = recorder

      recorder.ondataavailable = event => {
        if (event.data.size > 0) chunksRef.current.push(event.data)
      }
      recorder.onstop = async () => {
        const chunks = chunksRef.current
        chunksRef.current = []
        streamRef.current?.getTracks().forEach(track => track.stop())
        streamRef.current = null
        mediaRef.current = null
        setRecording(false)
        if (chunks.length === 0) return

        setTranscribing(true)
        try {
          const blob = new Blob(chunks, { type: mimeType })
          const transcript = await transcribeSarvamAudio(blob)
          setValue(transcript)
          setIsSpeaking(true) // Enable auto-speak for the response
          // Automatically trigger submission for "Hands-Free" feel
          window.setTimeout(() => {
            const btn = document.getElementById('chat-submit-btn')
            btn?.click()
          }, 100)
        } catch (err) {
          setError((err as Error).message || 'Voice transcription failed.')
        } finally {
          setTranscribing(false)
        }
      }

      recorder.start()
      setRecording(true)
    } catch (err) {
      streamRef.current?.getTracks().forEach(track => track.stop())
      streamRef.current = null
      setRecording(false)
      setError((err as Error).name === 'NotAllowedError' ? 'Microphone permission was blocked.' : 'Could not start voice input.')
    }
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onSubmit()
    }
  }

  return (
    <div className="relative">
      <div
        className="flex items-end gap-2 p-2.5 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[10px] focus-within:border-[var(--color-ink)] transition-colors"
        style={{ boxShadow: 'var(--shadow-xs)' }}
      >
        <textarea
          ref={textareaRef}
          value={value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={onKey}
          disabled={busy || transcribing}
          rows={1}
          aria-label="Ask Denta message"
          placeholder="Ask Denta anything about Riverside — production, claims, providers, schedule…"
          className="flex-1 resize-none bg-transparent outline-none text-[14px] text-[var(--color-ink)] placeholder:text-[var(--color-ink-tertiary)] leading-[1.5] min-h-[22px] max-h-[140px]"
        />
        <button
          onClick={onVoice}
          disabled={busy || transcribing}
          aria-label={recording ? 'Stop voice input' : 'Start voice input'}
          title={recording ? 'Stop voice input' : 'Ask with voice'}
          className={cx(
            'flex-shrink-0 w-7 h-7 rounded-[6px] flex items-center justify-center transition-colors',
            recording
              ? 'bg-[var(--color-negative)] text-white hover:bg-[var(--color-negative)]'
              : 'border border-[var(--color-hairline)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:border-[var(--color-ink)]',
            (busy || transcribing) && 'opacity-40 cursor-not-allowed'
          )}
        >
          {transcribing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2.2} />
          ) : (
            <Mic className={cx('w-3.5 h-3.5', recording && 'animate-pulse')} strokeWidth={2.2} />
          )}
        </button>
        {busy ? (
          <button
            onClick={onCancel}
            aria-label="Stop generating"
            className="flex-shrink-0 w-7 h-7 rounded-[6px] bg-[var(--color-ink)] text-white flex items-center justify-center hover:bg-black"
          >
            <Square className="w-3 h-3" fill="currentColor" strokeWidth={0} />
          </button>
        ) : (
          <button
            id="chat-submit-btn"
            onClick={onSubmit}
            disabled={!value.trim()}
            aria-label="Send message"
            className="flex-shrink-0 w-7 h-7 rounded-[6px] bg-[var(--color-ink)] text-white flex items-center justify-center hover:bg-black disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ArrowUp className="w-3.5 h-3.5" strokeWidth={2.5} />
          </button>
        )}
      </div>
      <div className="flex items-center justify-between mt-1.5 px-1">
        <p className="text-[11px] text-[var(--color-ink-tertiary)]">
          Sarvam voice + live agent graph · grounded on Dentrix, QuickBooks, and Gusto
        </p>
        {error && (
          <p className="text-[11px] text-[var(--color-negative)]">{error}</p>
        )}
      </div>
    </div>
  )
}
