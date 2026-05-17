# TryDenta Agent Architecture Research

Last updated: 2026-05-17

## Sources Read

- LangGraph JavaScript interrupts: https://docs.langchain.com/oss/javascript/langgraph/interrupts
- LangGraph JavaScript persistence: https://docs.langchain.com/oss/javascript/langgraph/persistence
- LangGraph JavaScript streaming: https://docs.langchain.com/oss/javascript/langgraph/streaming
- LangGraph JavaScript graph API, conditional routing, Send, Command: https://docs.langchain.com/oss/javascript/langgraph/use-graph-api
- LangGraph.js Send API reference: https://langchain-ai.github.io/langgraphjs/reference/classes/langgraph.Send.html
- OpenAI structured outputs: https://developers.openai.com/api/docs/guides/structured-outputs
- OpenAI Codex use cases: https://developers.openai.com/codex/use-cases
- Sarvam API overview: https://docs.sarvam.ai/api-reference-docs/introduction
- Sarvam STT streaming: https://docs.sarvam.ai/api-reference-docs/api-guides-tutorials/speech-to-text/streaming-api
- Sarvam chat completions and model guidance: https://docs.sarvam.ai/api-reference-docs/chat/chat-completions and https://docs.sarvam.ai/api-reference-docs/models/sarvam-105b
- Sarvam streaming TTS: https://docs.sarvam.ai/api-reference-docs/api-guides-tutorials/text-to-speech/streaming-api/web-socket
- Clinical cognitive-load research: https://www.nature.com/articles/s41746-025-02243-4
- Clinical decision-support interface review: https://pubmed.ncbi.nlm.nih.gov/40300487/

## What Real Agent Systems Do

Real agent systems separate decision, data, execution, and presentation. The LLM should produce a typed intent or typed response object; the workflow engine should route on that object; tools should fetch or mutate data through typed contracts; the UI should render structured events. OpenAI structured-output guidance explicitly supports Zod in JavaScript for schema-shaped model output, which is the right boundary for intent classification and card/view-model generation.

LangGraph's JavaScript documentation makes durable human-in-the-loop behavior explicit: an interrupt pauses execution, a checkpointer saves the graph state, `thread_id` points to the saved state, and a later `Command({ resume: ... })` resumes the same node. Persistence is not optional for approvals because the UI click happens in a later HTTP request. The docs also distinguish custom streaming from debug streaming: debug mode includes node names and state, while custom streaming is the right surface for user-facing status, cards, answers, approvals, and errors.

Real systems avoid open-ended tool loops for dashboards. LangGraph conditional edges and `Send` support deterministic routing, fan-out, and map-reduce without pretending a chat transcript is a workflow engine. Independent Dentrix, QuickBooks, and Gusto reads should be parallelized because the graph runtime model treats each superstep as a place where multiple nodes can run together.

Real clinical software reduces cognitive load. The EHR usability research found that poor usability and information overload increase physician cognitive load, while workflow-aligned systems reduce effort. The clinical decision-support review found clinicians prefer dashboards with clear graphs/tables and dislike high alert frequency. For TryDenta, that means compact operational cards, low-noise alerts, clear action states, and no developer telemetry in the dentist's screen.

## What Fake Or Scripted Demos Do Wrong

Fake demos route by exact prompt fragments, then return one canned paragraph per button. They show progress theater such as stage labels, tool logs, and iteration counters, which proves the engine is being exposed instead of the result. They create approvals as props for a scene rather than durable state transitions. They quote numbers in prose without preserving a data lineage back to the query result.

Fake demos also overfit to expected interview prompts. A reviewer can break them by asking the same question with a different phrasing, asking a cross-domain operational question, or clicking the same approval twice. If the system only knows "the four suggested chips," it is not an agent architecture.

## How TryDenta Must Change

TryDenta can keep mock dental data, but it must treat that data as a practice database. Every response must flow through the same pipeline:

1. Typed intent: domain, goal, entities, time range, requested action, risk, required data.
2. Plan: choose data sources and read tools from the intent, not from exact prompt text.
3. Data access: fetch query results in parallel where independent.
4. Evidence: compute facts, totals, rankings, deltas, and missing-data notes from rows.
5. Reasoning: produce a structured summary, evidence list, recommendation, confidence, and optional approval plan.
6. View model: emit typed card data and clean answer text.
7. Approval: create durable, idempotent approval rows only when the intent's requested action needs review.
8. Streaming: emit only `status`, `card`, `answer`, `approval_needed`, and `error`.

Sarvam should be a language layer, not a source of invented facts. Sarvam chat can phrase summaries from validated evidence, Sarvam STT can turn speech into the same text query path, and Sarvam TTS can read the BLUF answer back. The data and approval decisions stay inside TryDenta's typed pipeline.

## Architecture Principles For This Refactor

- No one-answer-per-question mapping.
- No "Ask button equals canned scene" behavior.
- Buttons pass context into the same agent endpoint that typed questions use.
- A new phrasing of a known goal should route through the same intent and evidence pipeline.
- A weird-but-valid dental operations question should answer from available data or explain the missing data.
- No number can appear in the answer unless it is present in retrieved evidence.
- Approvals are state transitions, not static UI props.
- Browser evidence and anti-script tests are required before claiming completion.
