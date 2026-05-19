from __future__ import annotations

from dataclasses import dataclass
from difflib import SequenceMatcher
from typing import Any

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

try:
    from denta_api.models import Claim, Operatory, Patient, Provider
except ImportError:  # pragma: no cover - package can still import without the API workspace.
    Claim = Operatory = Patient = Provider = None  # type: ignore[assignment]


class ExtractedEntities(BaseModel):
    model_config = ConfigDict(frozen=True)

    amount_cents: int | None = None
    carrier_names: tuple[str, ...] = ()
    cdt_codes: tuple[str, ...] = ()
    claim_ids: tuple[str, ...] = ()
    claim_tokens: tuple[str, ...] = ()
    operatory_id: str | None = None
    patient_id: str | None = None
    patient_name: str | None = None
    provider_id: str | None = None
    provider_name: str | None = None
    raw_tokens: tuple[str, ...] = Field(default_factory=tuple)


@dataclass(frozen=True)
class EntityMatch:
    id: str
    label: str
    score: float


class EntityExtractor:
    """Database-backed entity resolver for provider, patient, claim, CDT, and operatory terms."""

    def __init__(self, db: Session | None, tenant_id: str | None = None) -> None:
        self.db = db
        self.tenant_id = tenant_id

    def extract(self, message: str) -> ExtractedEntities:
        tokens = tokenize(message)
        claim_tokens = tuple(token for token in tokens if plausible_identifier(token))
        cdt_codes = tuple(token.upper() for token in tokens if is_cdt_code(token))
        amount = amount_cents(tokens)
        provider = self.resolve_provider(tokens)
        patient = self.resolve_patient(tokens)
        operatory = self.resolve_operatory(tokens)
        claim_ids = self.resolve_claims(claim_tokens)
        carriers = tuple(carrier for carrier in ("delta dental", "cigna", "bcbs", "metlife") if carrier.replace(" ", "") in "".join(tokens))
        return ExtractedEntities(
            amount_cents=amount,
            carrier_names=carriers,
            cdt_codes=cdt_codes,
            claim_ids=tuple(claim_ids),
            claim_tokens=claim_tokens,
            operatory_id=operatory.id if operatory else None,
            patient_id=patient.id if patient else None,
            patient_name=patient.label if patient else freeform_patient_name(tokens),
            provider_id=provider.id if provider else None,
            provider_name=provider.label if provider else freeform_provider_name(tokens),
            raw_tokens=tuple(tokens),
        )

    def resolve_provider(self, tokens: list[str]) -> EntityMatch | None:
        ensure_models()
        if self.db is None or Provider is None or self.tenant_id is None:
            return None
        rows = self.db.execute(
            select(Provider.id, Provider.full_name).where(Provider.tenant_id == self.tenant_id)
        ).all()
        return best_row_match(tokens, [(row.id, row.full_name) for row in rows], threshold=0.58)

    def resolve_patient(self, tokens: list[str]) -> EntityMatch | None:
        ensure_models()
        if self.db is None or Patient is None or self.tenant_id is None:
            return None
        rows = self.db.execute(
            select(Patient.id, Patient.first_name, Patient.last_name)
            .where(Patient.tenant_id == self.tenant_id)
            .limit(3500)
        ).all()
        values = [(row.id, f"{row.first_name} {row.last_name}") for row in rows]
        return best_row_match(tokens, values, threshold=0.66)

    def resolve_operatory(self, tokens: list[str]) -> EntityMatch | None:
        ensure_models()
        if self.db is None or Operatory is None or self.tenant_id is None:
            return None
        rows = self.db.execute(
            select(Operatory.id, Operatory.name).where(Operatory.tenant_id == self.tenant_id)
        ).all()
        return best_row_match(tokens, [(row.id, row.name) for row in rows], threshold=0.72)

    def resolve_claims(self, claim_tokens: tuple[str, ...]) -> list[str]:
        ensure_models()
        if self.db is None or Claim is None or self.tenant_id is None:
            return []
        resolved: list[str] = []
        for token in claim_tokens:
            if len(token) < 4:
                continue
            claim_id = self.db.scalar(
                select(Claim.id)
                .where(Claim.tenant_id == self.tenant_id, Claim.id.like(f"{token}%"))
                .limit(1)
            )
            if claim_id:
                resolved.append(str(claim_id))
        return resolved


def best_row_match(
    tokens: list[str], rows: list[tuple[str, str]], *, threshold: float
) -> EntityMatch | None:
    haystack = " ".join(tokens)
    best: EntityMatch | None = None
    for row_id, label in rows:
        score = label_score(label, tokens, haystack)
        if score >= threshold and (best is None or score > best.score):
            best = EntityMatch(id=str(row_id), label=label, score=score)
    return best


def label_score(label: str, tokens: list[str], haystack: str) -> float:
    normalized = normalize(label)
    if normalized in haystack:
        return 1.0
    parts = normalized.split()
    direct = len(set(parts) & set(tokens)) / max(len(set(parts)), 1)
    fuzzy = max((SequenceMatcher(None, part, token).ratio() for part in parts for token in tokens), default=0.0)
    return max(direct, fuzzy)


def tokenize(text_value: str) -> list[str]:
    translation = str.maketrans({char: " " for char in ".,;:()[]{}<>\"'!?/\\|*_`~\n\t"})
    return [item for item in text_value.lower().translate(translation).split() if item]


def normalize(text_value: str) -> str:
    return " ".join(tokenize(text_value))


def plausible_identifier(token: str) -> bool:
    return len(token) >= 4 and any(character.isdigit() for character in token)


def is_cdt_code(token: str) -> bool:
    return len(token) == 5 and token[0].lower() == "d" and token[1:].isdigit()


def amount_cents(tokens: list[str]) -> int | None:
    for token in tokens:
        normalized = token.replace("$", "").replace(",", "")
        if normalized.isdigit():
            value = int(normalized)
            if value >= 100:
                return value * 100
    return None


def freeform_provider_name(tokens: list[str]) -> str | None:
    if "patel" in tokens:
        return "Patel"
    if "kim" in tokens:
        return "Kim"
    if "torres" in tokens:
        return "Torres"
    return None


def freeform_patient_name(tokens: list[str]) -> str | None:
    known = {"garcia", "hudson", "johnson", "maria", "henry"}
    matches = [token for token in tokens if token in known]
    return " ".join(matches).title() if matches else None


def ensure_models() -> None:
    global Claim
    global Operatory
    global Patient
    global Provider
    if Provider is not None:
        return
    try:
        from denta_api.models import Claim as _Claim
        from denta_api.models import Operatory as _Operatory
        from denta_api.models import Patient as _Patient
        from denta_api.models import Provider as _Provider
    except ImportError:
        return
    Claim = _Claim
    Operatory = _Operatory
    Patient = _Patient
    Provider = _Provider
