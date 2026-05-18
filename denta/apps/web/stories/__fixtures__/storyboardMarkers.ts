export const saraMarkers = {
  date: "[today date]",
  productionLine: "[production goal] goal · [scheduled production] scheduled · [gap amount]",
  agentState: "[agent listening state]",
  agentGreeting:
    "[agent greeting with open slots and pre-scored recall candidates from Open Dental]",
  filteredIntent: "[patient asked to show a specific slot candidate set]",
  callConfirmation: "[agent confirms selected recall patient and opens side panel]",
  hitlQuestion: "[book patient at selected time, operatory, provider, and appointment length]",
  goalCounter: "[scheduled production after approval]",
  toolSlot: "schedule_find_slots",
  toolContext: "patient_get_recall_context",
  toolBook: "schedule_book"
};

export const marcusMarkers = {
  command: "[why is location collection rate down]",
  answer:
    "[grounded answer with carrier, unpaid claims, denial reason, semantic metric, and citations]",
  collectionRow: "[location collection-rate row with one underperforming location]",
  batchDraft: "[batch appeal drafts with per-claim confidence and editable source citations]",
  reportingPrompt: "[daysheet and QuickBooks posting prompt]",
  payrollGate: "[payroll preview gate with honest Gusto limitation]",
  toolCompare: "metrics_compare_window",
  toolClaims: "claims_aged_by_carrier",
  toolSearch: "pgvector_search",
  toolAppeal: "claim_post_appeal",
  toolDaysheet: "daysheet_generate",
  toolQbo: "qbo_deposit_create"
};

export const priyaMarkers = {
  queueTitle: "[recall workbench ranked patient queue]",
  score: "[call confidence score with explainable features]",
  selectedBlock: "[selected outbound recall block]",
  transcript: "[live transcript with simulated patient context]",
  takeover: "[recommended takeover for insurance complexity]",
  handback: "[hand back with requested booking date]",
  voiceConfirm: "[voice confirmation approval card]",
  toolScore: "recall_score_batch",
  toolCallStart: "call_start",
  toolTakeover: "call_takeover",
  toolTranscript: "call_transcript_get",
  toolSchedule: "schedule_book"
};

export const screenNames = [
  "HuddleHome",
  "RecallDrawer",
  "CallSidePanel",
  "HITLApprovalCard",
  "TodayColumn",
  "OpsHome",
  "KPIWall",
  "CommandPalette",
  "AnswerPanel",
  "BatchDraftHITL",
  "DaysheetReview",
  "QBOPostConfirm",
  "PayrollPreviewGate",
  "RecallWorkbench",
  "ScoreInspector",
  "CallQueueDock",
  "LiveTranscript",
  "TakeoverBanner",
  "HandbackPrompt"
] as const;
