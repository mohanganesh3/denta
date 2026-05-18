from __future__ import annotations

from datetime import date
from decimal import Decimal
from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field, SecretStr


class QboBase(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="allow")


class QboOAuthConfig(BaseModel):
    client_id: str
    client_secret: SecretStr
    redirect_uri: str
    auth_url: str = "https://appcenter.intuit.com/connect/oauth2"
    token_url: str = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer"
    scope: str = "com.intuit.quickbooks.accounting"


class QboTokenResponse(QboBase):
    access_token: SecretStr
    refresh_token: SecretStr | None = None
    expires_in: int = 3600
    token_type: str = "bearer"
    x_refresh_token_expires_in: int | None = None


class QboRef(QboBase):
    value: str
    name: str | None = None


class QboPostingType(StrEnum):
    debit = "Debit"
    credit = "Credit"


class QboEntity(QboBase):
    type: str = Field(alias="Type")
    entity_ref: QboRef = Field(alias="EntityRef")


class QboJournalEntryLineDetail(QboBase):
    posting_type: QboPostingType = Field(alias="PostingType")
    account_ref: QboRef = Field(alias="AccountRef")
    entity: QboEntity | None = Field(default=None, alias="Entity")


class QboJournalEntryLine(QboBase):
    detail_type: str = Field(default="JournalEntryLineDetail", alias="DetailType")
    amount: Decimal = Field(alias="Amount")
    description: str | None = Field(default=None, alias="Description")
    journal_entry_line_detail: QboJournalEntryLineDetail = Field(
        alias="JournalEntryLineDetail"
    )


class QboJournalEntryCreate(QboBase):
    line: list[QboJournalEntryLine] = Field(alias="Line")
    txn_date: date = Field(alias="TxnDate")
    private_note: str | None = Field(default=None, alias="PrivateNote")
    doc_number: str | None = Field(default=None, alias="DocNumber")


class QboJournalEntry(QboBase):
    id: str = Field(alias="Id")
    sync_token: str | None = Field(default=None, alias="SyncToken")
    txn_date: str | None = Field(default=None, alias="TxnDate")
    doc_number: str | None = Field(default=None, alias="DocNumber")
    private_note: str | None = Field(default=None, alias="PrivateNote")
    line: list[dict[str, object]] = Field(default_factory=list, alias="Line")


class QboReportResponse(QboBase):
    header: dict[str, object] | None = Field(default=None, alias="Header")
    rows: dict[str, object] | None = Field(default=None, alias="Rows")
    columns: dict[str, object] | None = Field(default=None, alias="Columns")


class QboDentalAccountMap(BaseModel):
    production_income: QboRef
    patient_payments: QboRef
    insurance_payments: QboRef
    undeposited_funds: QboRef
    accounts_receivable: QboRef
    ppo_writeoffs: QboRef
    wages_expense: QboRef | None = None
    payroll_liability: QboRef | None = None
