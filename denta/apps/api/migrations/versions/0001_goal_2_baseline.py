"""goal 2 baseline schema

Revision ID: 0001_goal_2
Revises:
Create Date: 2026-05-17 00:00:00.000000
"""

from collections.abc import Sequence

from alembic import op
from denta_api.models import Base

revision: str = "0001_goal_2"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    Base.metadata.create_all(bind=op.get_bind())


def downgrade() -> None:
    Base.metadata.drop_all(bind=op.get_bind())
