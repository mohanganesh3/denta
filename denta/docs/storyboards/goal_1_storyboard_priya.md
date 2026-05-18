# Goal 1 Storyboard - Priya Patel

## Surface
`RecallWorkbench`, `ScoreInspector`, `CallQueueDock`, `LiveTranscript`, `TakeoverBanner`,
`HandbackPrompt`.

## Scene
Priya Patel opens the Recall Workbench at 2:00 PM Wednesday. The default list has 38 patients,
ranked by clinical priority, unscheduled treatment-plan value, and likelihood to book. The top row is
a `$3,400` crown case from four months ago. A small chip shows `Call Confidence 0.81`; hover opens
the ScoreInspector with the features that produced the score: last contact 19 days ago, no prior
no-shows, email and SMS available, and active primary carrier.

Priya shift-clicks 12 rows and starts an outbound block. The Voice subagent creates a call queue.
Each call opens a WebRTC room between the operator tab and a simulated patient tab. The operator
sees transcript streaming, tool status, and takeover state. The simulated patient hears Sarvam
Bulbul v3 voice `aditya`.

On call 7, Henry asks whether a new BCBS PPO will cover a crown after switching in June. Insurance
complexity crosses the transfer threshold. The transcript banner turns amber with "Recommended
takeover." Priya presses `Take over (Cmd+T)`. TTS mutes mid-utterance. Priya talks live for 90
seconds, then presses `Hand back (Cmd+H)` and says: "Book Henry, June 12 morning." The agent resumes,
confirms with Henry, and calls SchedulingAgent with HITL.

## Required Tool Trace
1. `recall_score_batch(limit=38)`
2. `call_start(call_id=..., patient_id=...)`
3. `call_takeover(call_id=..., reason='insurance_complexity')`
4. `call_transcript_get(call_id=...)`
5. `schedule_book(patient_id=..., date='2026-06-12', hitl=True)`
6. `audit_emit(action='call_takeover')`

## HITL Moment
The VoiceConfirm card displays the transcript snippet that triggered booking, the slot, provider,
procedure, and source rows. The appointment does not write to Open Dental until Priya approves.

## Acceptance Fixture
The demo must prove takeover, hand-back, transcript persistence, appointment HITL, and audit trail.
Latency logs must show first audible response and barge-in timing.
