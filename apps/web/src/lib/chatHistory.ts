/**
 * chatHistory.ts — turns the message timeline into a clean
 * user/model/user/model history for the live model provider.
 *
 * Why this needs its own module:
 *   1. Rich card messages (morning-briefing, ar-breakdown, claim-actions,
 *      etc.) don't carry text content. If we filter them out we end up
 *      with consecutive user turns, and some model providers reject or
 *      mishandle that shape.
 *   2. Streaming placeholders ("") must be excluded.
 *   3. Successive same-role turns must be merged or dropped.
 */

import type { Message } from './types'
import type { ChatTurn } from './sarvam'

// Hard-coded synopses for cards that don't have one set on the message.
// These are used only as a last-resort filler for history alternation —
// the user-visible UI doesn't rely on them.
const FALLBACK_SYNOPSIS: Record<string, string> = {
  'morning-briefing':
    'Showed the morning briefing: Moneyball metrics, three flagged anomalies (AR 90+ growing on Delta Dental, hygiene reappointment dropped 6pt, schedule gap tomorrow 2-4PM with Dr. Patel).',
  'ar-breakdown':
    'Showed AR aging by carrier. Total AR $43,200; AR 90+ at $7,540 (17.4% of total) vs peer median 8.5%. Delta Dental PPO is the pattern: 3 D2740 crown claims stalled 67+ days, all missing pre-authorization.',
  'claim-actions':
    'Drafted appeals for the 3 stalled Delta Dental D2740 claims (Martinez $2,450, Thompson $1,340, Williams $1,100). Each is in the approval queue. Submission held until pre-auth documentation is attached.',
  'provider-scorecards':
    'Showed provider scorecards. Dr. Chen $682 / exam, Sarah Kim $540, Mike Torres $415, Dr. Patel $412 (peer median $610). Dr. Patel\'s payroll ratio 34.1% vs 28% target driven by 3 unfilled restorative slots — scheduling issue, not performance.',
  'schedule-match':
    'Found tomorrow\'s 2-4PM gap with Dr. Patel and matched 3 unscheduled accepted treatment plans (Nguyen D2740, Park D2740, Brown D3330). Estimated recovered production $4,440. Outreach drafts queued for approval.',
  'proactive-alert':
    'Surfaced a fresh cancellation: Dr. Raj Patel tomorrow 2:00-4:00 PM (120 min). Three accepted plans individually fit the slot; first acceptance books after review.',
}

export function buildModelHistory(messages: Message[]): ChatTurn[] {
  const turns: ChatTurn[] = []

  for (const m of messages) {
    let role: 'user' | 'model' | null = null
    let text = ''

    if (m.kind === 'user') {
      role = 'user'
      text = m.text
    } else if (m.kind === 'agent-text') {
      // Skip empty / streaming placeholders entirely
      if (!m.text || !m.text.trim()) continue
      role = 'model'
      text = m.text
    } else {
      // Rich card — use its synopsis (or fallback) so the agent has
      // a coherent transcript of what was shown.
      role = 'model'
      const synopsis = (m as { synopsis?: string }).synopsis
      text = synopsis || FALLBACK_SYNOPSIS[m.kind] || ''
      if (!text) continue
    }

    if (!text.trim()) continue

    // Merge consecutive same-role turns so provider history stays valid.
    const last = turns[turns.length - 1]
    if (last && last.role === role) {
      last.text = (last.text + '\n\n' + text).slice(0, 8000)
    } else {
      turns.push({ role, text })
    }
  }

  // Chat providers expect the first prior turn to be from the user. If
  // we start with a model turn, drop that prefix — the system instruction
  // already carries the current workflow context.
  while (turns.length > 0 && turns[0].role !== 'user') {
    turns.shift()
  }

  // Cap to last 20 turns to keep request size bounded
  return turns.slice(-20)
}
