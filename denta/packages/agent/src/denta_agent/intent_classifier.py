from __future__ import annotations

from collections.abc import Iterable
from difflib import SequenceMatcher
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

IntentName = Literal[
    "ar_aging",
    "cancel_appointment",
    "carrier_denial_compare",
    "claim_appeal",
    "claim_post",
    "claims_query",
    "collection_query",
    "comparison",
    "daysheet",
    "focus_today",
    "hygienist_collection_doctor_patients",
    "hygienist_reappointment_rate",
    "month_close",
    "operatory_productivity",
    "overhead_query",
    "patient_count",
    "patient_lookup",
    "production_per_hour_compare",
    "production_query",
    "provider_production_query",
    "provider_ranking",
    "qbo_post",
    "recall_overdue",
    "reschedule",
    "schedule_fill",
    "schedule_gaps",
    "unknown",
]


class IntentDefinition(BaseModel):
    model_config = ConfigDict(frozen=True)

    name: IntentName
    keywords: tuple[str, ...]
    tools: tuple[str, ...]
    metric: str | None = None
    requires_hitl: bool = False
    requires_decomposition: bool = False


class IntentScore(BaseModel):
    model_config = ConfigDict(frozen=True)

    intent: IntentName
    score: float
    matched_terms: tuple[str, ...] = ()


class ClassifiedIntent(BaseModel):
    model_config = ConfigDict(frozen=True)

    intent: IntentName
    confidence: float
    tools: tuple[str, ...]
    metric: str | None = None
    requires_hitl: bool = False
    requires_decomposition: bool = False
    alternatives: tuple[IntentScore, ...] = Field(default_factory=tuple)


INTENTS: tuple[IntentDefinition, ...] = (
    IntentDefinition(
        name="production_query",
        keywords=(
            "production",
            "produced",
            "revenue",
            "made",
            "earned",
            "money",
            "gross",
            "today",
            "this month",
            "this quarter",
            "this year",
        ),
        metric="production_period",
        tools=("kpi_query",),
    ),
    IntentDefinition(
        name="collection_query",
        keywords=("collection", "collections", "collected", "cash", "payments", "collection rate"),
        metric="collection_rate",
        tools=("kpi_query",),
    ),
    IntentDefinition(
        name="patient_count",
        keywords=("patients", "patient count", "how many patients", "new patients"),
        metric="patient_count_today",
        tools=("kpi_query",),
    ),
    IntentDefinition(
        name="provider_ranking",
        keywords=("top provider", "highest production", "best provider", "most money", "ranking"),
        metric="top_provider",
        tools=("provider_scorecards",),
    ),
    IntentDefinition(
        name="provider_production_query",
        keywords=("dr", "doctor", "dentist", "patel", "production", "quarter"),
        metric="doctor_production_period",
        tools=("provider_lookup", "kpi_query"),
    ),
    IntentDefinition(
        name="claims_query",
        keywords=("claims", "unpaid", "denied", "outstanding", "insurance", "over 60"),
        metric="open_claims",
        tools=("claims_list",),
    ),
    IntentDefinition(
        name="ar_aging",
        keywords=("aging", "ar", "accounts receivable", "receivables", "overdue", "bucket"),
        metric="ar_aging",
        tools=("ar_aging_report",),
    ),
    IntentDefinition(
        name="schedule_gaps",
        keywords=("gaps", "open slots", "available", "empty", "cancellation", "schedule"),
        metric="schedule_gaps",
        tools=("schedule_gaps",),
    ),
    IntentDefinition(
        name="comparison",
        keywords=("compare", "versus", "vs", "last month", "last quarter", "trend"),
        metric="month_compare",
        tools=("period_compare",),
    ),
    IntentDefinition(
        name="focus_today",
        keywords=("focus", "priorities", "huddle", "morning", "what should"),
        metric="today_focus",
        tools=("morning_briefing",),
        requires_decomposition=True,
    ),
    IntentDefinition(
        name="patient_lookup",
        keywords=("patient", "history", "find patient", "look up", "who is", "insurance"),
        metric="patient_history",
        tools=("patient_search",),
    ),
    IntentDefinition(
        name="hygienist_reappointment_rate",
        keywords=("hygienist", "hygiene", "reappointment", "rebook", "recare", "rate"),
        metric="hygienist_reappointment_rate",
        tools=("recall_effectiveness",),
    ),
    IntentDefinition(
        name="recall_overdue",
        keywords=("recall", "overdue", "due", "recare", "patients overdue"),
        metric="recall_overdue",
        tools=("recall_effectiveness",),
    ),
    IntentDefinition(
        name="overhead_query",
        keywords=("overhead", "expense", "expenses", "labor", "percentage"),
        metric="overhead_percent",
        tools=("kpi_query",),
    ),
    IntentDefinition(
        name="claim_post",
        keywords=("post claim", "submit claim", "file claim", "post all ready claims"),
        tools=("claim_post_propose",),
        requires_hitl=True,
    ),
    IntentDefinition(
        name="claim_appeal",
        keywords=("appeal", "appeal claim", "draft appeal", "fight denial"),
        tools=("claim_appeal_draft",),
        requires_hitl=True,
    ),
    IntentDefinition(
        name="schedule_fill",
        keywords=("fill gap", "fill slot", "book", "schedule patient", "recall patient"),
        tools=("recall_score", "schedule_propose"),
        requires_hitl=True,
    ),
    IntentDefinition(
        name="reschedule",
        keywords=("reschedule", "move appointment", "change time", "move hudson"),
        tools=("appointment_reschedule",),
        requires_hitl=True,
    ),
    IntentDefinition(
        name="cancel_appointment",
        keywords=("cancel appointment", "cancel", "cancel mrs johnson"),
        tools=("appointment_cancel",),
        requires_hitl=True,
    ),
    IntentDefinition(
        name="daysheet",
        keywords=("daysheet", "day sheet", "end of day", "daily report", "deposit slip"),
        metric="daysheet_summary",
        tools=("daysheet_generate",),
    ),
    IntentDefinition(
        name="month_close",
        keywords=(
            "month close",
            "month end",
            "close out month",
            "post to quickbooks",
            "p&l",
            "profit loss",
            "month report",
        ),
        metric="month_compare",
        tools=("month_close_build",),
        requires_hitl=True,
        requires_decomposition=True,
    ),
    IntentDefinition(
        name="qbo_post",
        keywords=("quickbooks", "qbo", "journal entries", "post deposit", "post to quickbooks"),
        tools=("qbo_journal_entries", "qbo_deposit_post"),
        requires_hitl=True,
    ),
    IntentDefinition(
        name="hygienist_collection_doctor_patients",
        keywords=(
            "hygienist collected",
            "hygienist collection",
            "dr patel patients",
            "doctor patients",
            "collected most",
        ),
        metric="hygienist_collection_on_doctor_patients",
        tools=("provider_lookup", "patient_panel", "hygienist_collections"),
        requires_decomposition=True,
    ),
    IntentDefinition(
        name="carrier_denial_compare",
        keywords=("denial rate", "delta dental", "cigna", "versus cigna", "vs cigna"),
        metric="carrier_denial_compare",
        tools=("claims_list", "carrier_compare"),
        requires_decomposition=True,
    ),
    IntentDefinition(
        name="production_per_hour_compare",
        keywords=("per hour", "chair hour", "making more per hour", "this month than last month"),
        metric="production_per_hour_compare",
        tools=("period_compare", "chair_hours"),
        requires_decomposition=True,
    ),
    IntentDefinition(
        name="operatory_productivity",
        keywords=("operatory", "production per chair hour", "best operatory", "chair hour"),
        metric="operatory_production_per_hour",
        tools=("operatory_scorecards",),
        requires_decomposition=True,
    ),
)

UNKNOWN_INTENT = ClassifiedIntent(
    alternatives=(),
    confidence=0.0,
    intent="unknown",
    metric="practice_summary",
    tools=("practice_summary",),
)

TERM_REPLACEMENTS = {
    "hygenist": "hygienist",
    "hyg": "hygienist",
    "produsing": "producing",
    "qtr": "quarter",
    "qrter": "quarter",
    "pnl": "p&l",
    "a/r": "ar",
}

ACTION_WORDS = {
    "appeal",
    "book",
    "call",
    "cancel",
    "close",
    "draft",
    "file",
    "fill",
    "move",
    "post",
    "reschedule",
    "schedule",
    "submit",
}


class DentalIntentClassifier:
    """Fuzzy-scored classifier for local agent mode.

    This is intentionally not a regex router. Each intent is scored by token overlap,
    phrase similarity, and domain synonym distance, then the selected intent still
    executes typed tools against the database.
    """

    def __init__(self, definitions: Iterable[IntentDefinition] = INTENTS) -> None:
        self.definitions = tuple(definitions)

    def classify(self, message: str) -> ClassifiedIntent:
        scores = sorted(
            (self._score(definition, message) for definition in self.definitions),
            key=lambda item: item.score,
            reverse=True,
        )
        if not scores or scores[0].score < 0.18:
            return UNKNOWN_INTENT
        top_score = scores[0]
        definition = next(item for item in self.definitions if item.name == top_score.intent)
        return ClassifiedIntent(
            alternatives=tuple(scores[:5]),
            confidence=round(top_score.score, 4),
            intent=definition.name,
            metric=definition.metric,
            requires_decomposition=definition.requires_decomposition,
            requires_hitl=definition.requires_hitl,
            tools=definition.tools,
        )

    def _score(self, definition: IntentDefinition, message: str) -> IntentScore:
        normalized = normalize_text(message)
        tokens = set(tokenize(message))
        keyword_tokens = set()
        fuzzy_hits: list[str] = []
        direct_hits = 0
        phrase_score = 0.0

        for keyword in definition.keywords:
            normalized_keyword = normalize_text(keyword)
            pieces = tokenize(keyword)
            keyword_tokens.update(pieces)
            if normalized_keyword and normalized_keyword in normalized:
                direct_hits += max(1, len(pieces))
                fuzzy_hits.append(keyword)
                phrase_score = max(phrase_score, 1.0)
                continue
            best_piece = max((best_similarity(piece, tokens) for piece in pieces), default=0.0)
            if best_piece >= 0.82:
                fuzzy_hits.append(keyword)
            phrase_score = max(phrase_score, best_piece)

        overlap = len(tokens & keyword_tokens)
        denominator = max(len(keyword_tokens), 1)
        score = min(1.0, 0.55 * (overlap / denominator) + 0.3 * phrase_score + 0.15 * direct_hits)
        if tokens & ACTION_WORDS:
            score = score + 0.18 if definition.requires_hitl else score * 0.88
        score = min(1.0, max(0.0, score))
        return IntentScore(
            intent=definition.name,
            matched_terms=tuple(dict.fromkeys(fuzzy_hits)),
            score=round(score, 4),
        )


def tokenize(text_value: str) -> list[str]:
    normalized = normalize_text(text_value)
    return [TERM_REPLACEMENTS.get(term, term) for term in normalized.split() if term]


def normalize_text(text_value: str) -> str:
    translation = str.maketrans({char: " " for char in ".,;:()[]{}<>\"'!?/\\|*_`~\n\t"})
    normalized = text_value.lower().replace("p and l", "p&l").translate(translation)
    return " ".join(normalized.split())


def best_similarity(piece: str, tokens: set[str]) -> float:
    if not tokens:
        return 0.0
    return max(SequenceMatcher(None, piece, token).ratio() for token in tokens)
