from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime

from denta_api.models import QuickBooksJournalEntryPost
from qbo_client import QboJournalEntry, QboJournalEntryCreate, QuickBooksClient, QuickBooksError
from sqlalchemy import select
from sqlalchemy.orm import Session


@dataclass(frozen=True)
class JournalEntryPostResult:
    qbo_id: str
    sync_token: str | None
    reused_existing: bool


class QuickBooksJournalEntryPoster:
    def __init__(self, db: Session) -> None:
        self.db = db

    async def post(
        self,
        *,
        tenant_id: str,
        realm_id: str,
        request_id: str,
        entry: QboJournalEntryCreate,
        client: QuickBooksClient,
    ) -> JournalEntryPostResult:
        existing = self.db.scalar(
            select(QuickBooksJournalEntryPost).where(
                QuickBooksJournalEntryPost.tenant_id == tenant_id,
                QuickBooksJournalEntryPost.realm_id == realm_id,
                QuickBooksJournalEntryPost.request_id == request_id,
            )
        )
        if existing is not None and existing.status == "posted" and existing.qbo_id is not None:
            return JournalEntryPostResult(
                qbo_id=existing.qbo_id,
                sync_token=existing.sync_token,
                reused_existing=True,
            )

        payload = entry.model_dump(by_alias=True, exclude_none=True, mode="json")
        if existing is None:
            record = QuickBooksJournalEntryPost(
                tenant_id=tenant_id,
                realm_id=realm_id,
                request_id=request_id,
                status="pending",
                payload=payload,
            )
            self.db.add(record)
            self.db.flush()
        else:
            record = existing
            record.status = "pending"
            record.payload = payload
            record.error_detail = None
        try:
            async with client as active_client:
                posted = await active_client.create_journal_entry(entry, request_id=request_id)
        except QuickBooksError as exc:
            record.status = "failed"
            record.error_detail = str(exc)
            self.db.commit()
            raise

        record.status = "posted"
        record.qbo_id = posted.id
        record.sync_token = posted.sync_token
        record.response_payload = posted.model_dump(by_alias=True, exclude_none=True, mode="json")
        record.posted_at = datetime.now(UTC)
        self.db.commit()
        return result_from_posted(posted)


def result_from_posted(posted: QboJournalEntry) -> JournalEntryPostResult:
    return JournalEntryPostResult(
        qbo_id=posted.id,
        sync_token=posted.sync_token,
        reused_existing=False,
    )
