/**
 * sarvam.ts — Sarvam AI client used by Ask Denta.
 *
 * Browser code calls the local Vite proxy at /sarvam-api so the API key stays
 * server-side during local demos. Set SARVAM_API_KEY in .env.local.
 */

const BASE_URL = import.meta.env.VITE_SARVAM_BASE_URL || '/sarvam-api'
const CHAT_MODEL = import.meta.env.VITE_SARVAM_MODEL || 'sarvam-30b'
const DIRECT_API_KEY = import.meta.env.VITE_SARVAM_API_KEY || ''
const TTS_SPEAKER = import.meta.env.VITE_SARVAM_TTS_VOICE || 'shubh'
const MAX_CHAT_TOKENS = CHAT_MODEL === 'sarvam-m' ? 2048 : 4096

export interface ChatTurn {
  role: 'user' | 'model'
  text: string
}

interface SarvamStreamChunk {
  choices?: Array<{
    delta?: {
      content?: string | null
      reasoning_content?: string | null
    }
    finish_reason?: string | null
  }>
}

interface SarvamTtsResponse {
  request_id?: string
  audios?: string[]
}

interface SarvamSttResponse {
  transcript?: string
  language_code?: string | null
}

export class SarvamError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message)
    this.name = 'SarvamError'
  }
}

export function hasSarvamConnection(): boolean {
  return BASE_URL.startsWith('/sarvam-api') || DIRECT_API_KEY.length > 10
}

function headers(contentType?: string): HeadersInit {
  const h: Record<string, string> = {}
  if (contentType) h['Content-Type'] = contentType
  if (DIRECT_API_KEY) h['api-subscription-key'] = DIRECT_API_KEY
  return h
}

async function parseError(res: Response): Promise<SarvamError> {
  let message = `HTTP ${res.status}`
  try {
    const body = await res.json()
    message = body?.error?.message || body?.message || message
  } catch {
    try {
      message = (await res.text()).slice(0, 240) || message
    } catch {
      /* ignore */
    }
  }
  return new SarvamError(message, res.status)
}

function stripThinkBlocks(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/i, '')
    .replace(/^\s+/, '')
}

/**
 * Streams a Sarvam chat completion. Sarvam emits OpenAI-style SSE chunks.
 * We ignore reasoning_content and stream only the assistant-facing answer.
 */
export async function* streamSarvam(
  systemInstruction: string,
  history: ChatTurn[],
  userMessage: string,
  signal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  if (!hasSarvamConnection()) {
    throw new SarvamError('Missing Sarvam connection. Set SARVAM_API_KEY in .env.local.')
  }

  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.map(turn => ({
      role: turn.role === 'model' ? 'assistant' : 'user',
      content: turn.text,
    })),
    { role: 'user', content: userMessage },
  ]

  let res: Response
  try {
    res = await fetch(`${BASE_URL}/v1/chat/completions`, {
      method: 'POST',
      headers: headers('application/json'),
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages,
        stream: true,
        temperature: 0.2,
        top_p: 0.9,
        max_tokens: MAX_CHAT_TOKENS,
        reasoning_effort: 'low',
        seed: 17,
      }),
      signal,
    })
  } catch (err) {
    if ((err as Error).name === 'AbortError') return
    throw new SarvamError(`Network error: ${(err as Error).message}`)
  }

  if (!res.ok) throw await parseError(res)
  if (!res.body) throw new SarvamError('Empty Sarvam response body.')

  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let rawContent = ''
  let totalText = ''
  let sawReasoning = false

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')

      let frameEnd: number
      while ((frameEnd = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, frameEnd).trim()
        buffer = buffer.slice(frameEnd + 2)
        if (!frame.startsWith('data:')) continue

        const payload = frame.slice(5).trim()
        if (payload === '[DONE]') {
          if (!totalText.trim()) {
            throw new SarvamError(
              sawReasoning
                ? 'Voice answer was incomplete. Retry or continue in text-only mode.'
                : 'Voice answer was empty. Retry or continue in text-only mode.'
            )
          }
          return
        }

        let chunk: SarvamStreamChunk
        try {
          chunk = JSON.parse(payload)
        } catch {
          continue
        }

        const choice = chunk.choices?.[0]
        const delta = choice?.delta
        if (delta?.reasoning_content) sawReasoning = true

        const content = delta?.content
        if (content) {
          rawContent += content
          const cleanedTotal = stripThinkBlocks(rawContent)
          const nextDelta = cleanedTotal.slice(totalText.length)
          if (nextDelta) {
            totalText = cleanedTotal
            yield nextDelta
          }
        }

        if (choice?.finish_reason && choice.finish_reason !== 'stop' && !totalText.trim()) {
          throw new SarvamError(`Sarvam generation stopped early (${choice.finish_reason}).`)
        }
      }
    }

    if (!totalText.trim()) {
      throw new SarvamError(
        sawReasoning
          ? 'Voice answer was incomplete. Retry or continue in text-only mode.'
          : 'Voice answer was empty. Retry or continue in text-only mode.'
      )
    }
  } finally {
    try { reader.releaseLock() } catch { /* ignore */ }
  }
}

export async function synthesizeSarvamSpeech(text: string, signal?: AbortSignal): Promise<string> {
  const spokenText = stripThinkBlocks(text)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2400)

  if (!spokenText) throw new SarvamError('No text available for speech.')

  const res = await fetch(`${BASE_URL}/text-to-speech`, {
    method: 'POST',
    headers: headers('application/json'),
    body: JSON.stringify({
      text: spokenText,
      target_language_code: 'en-IN',
      model: 'bulbul:v3',
      speaker: TTS_SPEAKER,
      pace: 1.04,
      output_audio_codec: 'mp3',
      speech_sample_rate: 24000,
      temperature: 0.45,
    }),
    signal,
  })

  if (!res.ok) throw await parseError(res)
  const body = (await res.json()) as SarvamTtsResponse
  const audio = body.audios?.[0]
  if (!audio) throw new SarvamError('Sarvam TTS returned no audio.')

  const binary = window.atob(audio)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }))
}

export async function transcribeSarvamAudio(audio: Blob, signal?: AbortSignal): Promise<string> {
  const form = new FormData()
  form.append('file', audio, 'ask-denta.webm')
  form.append('model', 'saaras:v3')
  form.append('mode', 'transcribe')
  form.append('language_code', 'en-IN')

  const res = await fetch(`${BASE_URL}/speech-to-text`, {
    method: 'POST',
    headers: headers(),
    body: form,
    signal,
  })

  if (!res.ok) throw await parseError(res)
  const body = (await res.json()) as SarvamSttResponse
  const transcript = body.transcript?.trim()
  if (!transcript) throw new SarvamError('Sarvam STT returned an empty transcript.')
  return transcript
}
