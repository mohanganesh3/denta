"""goal 4 open dental cache

Revision ID: 0003_goal_4
Revises: 0002_goal_8
Create Date: 2026-05-18 00:00:00.000000
"""

from collections.abc import Sequence

from alembic import op
from denta_api.models import Base

revision: str = "0003_goal_4"
down_revision: str | None = "0002_goal_8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = (
    "od_patients",
    "od_appointments",
    "od_procedurelogs",
    "od_claims",
    "od_claimprocs",
    "od_webhook_events",
)


def upgrade() -> None:
    bind = op.get_bind()
    for table_name in TABLES:
        Base.metadata.tables[table_name].create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    for table_name in reversed(TABLES):
        Base.metadata.tables[table_name].drop(bind=bind, checkfirst=True)
