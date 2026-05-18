# 10 - Voice

## Purpose

Voice supports outbound recall/reschedule calls, browser copilot voice, manual takeover, and
transcript-backed audit.

## Wireframe

```text
+----------------------------------------------------------------------------------+
| Breadcrumb: Practice / Voice                                                      |
| Voice Agent                                                                       |
|                                                                                  |
| +------------------------------+ +---------------------------------------------+ |
| | Call queue                   | | Live transcript                             | |
| | 1 Maria G  recall fill       | | Agent: Good morning, this is Denta...       | |
| | 2 Henry W  reschedule        | | Patient: Can we do June instead?            | |
| | 3 Sofia R  treatment plan    | | Agent: I can check morning slots.           | |
| | [Start simulated call]       | | [Take over] [Hand back]                    | |
| +------------------------------+ +---------------------------------------------+ |
|                                                                                  |
| Call history: outcome, transcript, HITL state, appointment write status           |
+----------------------------------------------------------------------------------+
```

## Interactions

- Simulated outbound call opens a patient tab and operator tab.
- Takeover pauses TTS and unmutes the operator.
- Hand-back resumes from persisted graph state.
- Appointment booking always creates a VoiceConfirm HITL card.

## Data Requirements

- Recall patient context comes from Open Dental cache.
- STT and TTS route through server-side Sarvam proxies.
- Transcripts and audio metadata persist with call ID and turn index.
