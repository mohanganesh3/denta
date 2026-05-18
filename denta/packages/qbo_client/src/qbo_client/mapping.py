from __future__ import annotations

from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from qbo_client.models import (
    QboDentalAccountMap,
    QboJournalEntryCreate,
    QboJournalEntryLine,
    QboJournalEntryLineDetail,
    QboPostingType,
    QboRef,
)


def cents_to_decimal(cents: int) -> Decimal:
    return (Decimal(cents) / Decimal(100)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def service_item_name(*, cdt_code: str, provider_name: str) -> str:
    return f"{cdt_code} Production Income:{provider_name}"


def build_daysheet_journal_entry(
    *,
    account_map: QboDentalAccountMap,
    txn_date: date,
    doc_number: str,
    production_cents: int,
    patient_collections_cents: int,
    insurance_collections_cents: int,
    writeoff_cents: int,
    location_name: str,
) -> QboJournalEntryCreate:
    total_collections = patient_collections_cents + insurance_collections_cents
    lines = [
        line(
            posting_type=QboPostingType.debit,
            amount_cents=total_collections,
            account_ref=account_map.undeposited_funds,
            description=f"{location_name} daily collections",
        ),
        line(
            posting_type=QboPostingType.debit,
            amount_cents=max(production_cents - total_collections - writeoff_cents, 0),
            account_ref=account_map.accounts_receivable,
            description=f"{location_name} remaining receivables",
        ),
        line(
            posting_type=QboPostingType.debit,
            amount_cents=writeoff_cents,
            account_ref=account_map.ppo_writeoffs,
            description=f"{location_name} PPO write-offs",
        ),
        line(
            posting_type=QboPostingType.credit,
            amount_cents=production_cents,
            account_ref=account_map.production_income,
            description=f"{location_name} net production",
        ),
    ]
    return QboJournalEntryCreate(
        TxnDate=txn_date,
        DocNumber=doc_number,
        PrivateNote=f"Denta daysheet posting for {location_name}",
        Line=[item for item in lines if item.amount > 0],
    )


def line(
    *,
    posting_type: QboPostingType,
    amount_cents: int,
    account_ref: QboRef,
    description: str,
) -> QboJournalEntryLine:
    return QboJournalEntryLine(
        Amount=cents_to_decimal(amount_cents),
        Description=description,
        JournalEntryLineDetail=QboJournalEntryLineDetail(
            PostingType=posting_type,
            AccountRef=account_ref,
        ),
    )
