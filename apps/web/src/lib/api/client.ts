/**
 * api/client.ts — typed fetch wrapper for the Denta API.
 *
 * Reads the demo token from env (compile-time) and attaches it to every
 * request. Errors are normalized into ApiError with status + message.
 */

const TOKEN = (import.meta.env.VITE_DENTA_DEMO_TOKEN as string) || 'demo-2026'
const BASE = (import.meta.env.VITE_DENTA_API_BASE as string) || '/api'

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message)
    this.name = 'ApiError'
  }
}

export interface ApiOptions {
  signal?: AbortSignal
  body?: unknown
}

async function request<T>(method: 'GET' | 'POST', path: string, opts: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Denta-Demo-Token': TOKEN,
  }
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    signal: opts.signal,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  if (!res.ok) {
    let msg = `HTTP ${res.status}`
    try {
      const body = await res.json()
      msg = (body as { message?: string; error?: string }).message
        ?? (body as { error?: string }).error
        ?? msg
    } catch {
      /* ignore */
    }
    throw new ApiError(msg, res.status)
  }
  return res.json() as Promise<T>
}

export const api = {
  get: <T>(path: string, opts?: ApiOptions) => request<T>('GET', path, opts),
  post: <T>(path: string, body?: unknown, opts?: ApiOptions) =>
    request<T>('POST', path, { ...opts, body: body ?? {} }),
  // For SSE the EventSource API can't set headers, so we pass the token as a query param.
  // Returns the raw URL for EventSource construction.
  ssePath: (path: string): string => `${BASE}${path}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(TOKEN)}`,
  // For POST + SSE we use fetch + ReadableStream (EventSource doesn't POST).
  postStream: async (path: string, body: unknown, signal?: AbortSignal): Promise<Response> => {
    const res = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Denta-Demo-Token': TOKEN,
      },
      body: JSON.stringify(body),
      signal,
    })
    if (!res.ok || !res.body) throw new ApiError(`POST stream failed ${res.status}`, res.status)
    return res
  },
}

/**
 * Parses an SSE stream body into a sequence of (event, data) frames.
 * Yields one frame at a time. Keeps a buffer so multi-chunk frames work.
 */
export async function* parseSSE(stream: ReadableStream<Uint8Array>): AsyncGenerator<{ event: string; data: string }, void, unknown> {
  const reader = stream.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let frameEnd: number
      while ((frameEnd = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, frameEnd)
        buffer = buffer.slice(frameEnd + 2)
        const lines = frame.split('\n')
        let event = 'message'
        const dataLines: string[] = []
        for (const line of lines) {
          if (line.startsWith('event:')) event = line.slice(6).trim()
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
        }
        if (dataLines.length > 0) {
          yield { event, data: dataLines.join('\n') }
        }
      }
    }
  } finally {
    try { reader.releaseLock() } catch { /* */ }
  }
}
