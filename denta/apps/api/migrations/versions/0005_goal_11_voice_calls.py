"""goal 11 voice calls and transcripts

Revision ID: 0005_goal_11
Revises: 0004_goal_5
Create Date: 2026-05-18 00:00:00.000000
"""

from collections.abc import Sequence

from alembic import op
from denta_api.models import Base

revision: str = "0005_goal_11"
down_revision: str | None = "0004_goal_5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = ("voice_calls", "voice_transcripts")


def upgrade() -> None:
    bind = op.get_bind()
    for table_name in TABLES:
        Base.metadata.tables[table_name].create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    for table_name in reversed(TABLES):
        Base.metadata.tables[table_name].drop(bind=bind, checkfirst=True)
