"""goal 13 observability audit columns

Revision ID: 0006_goal_13
Revises: 0005_goal_11
Create Date: 2026-05-18 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect

revision: str = "0006_goal_13"
down_revision: str | None = "0005_goal_11"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    existing_columns = {column["name"] for column in inspect(bind).get_columns("audit_log")}
    existing_indexes = {index["name"] for index in inspect(bind).get_indexes("audit_log")}
    for name, column_type in COLUMNS:
        if name not in existing_columns:
            op.add_column("audit_log", sa.Column(name, column_type, nullable=True))
    for name, _column_type in COLUMNS:
        index_name = f"ix_audit_log_{name}"
        if index_name not in existing_indexes:
            op.create_index(index_name, "audit_log", [name])


def downgrade() -> None:
    bind = op.get_bind()
    existing_columns = {column["name"] for column in inspect(bind).get_columns("audit_log")}
    existing_indexes = {index["name"] for index in inspect(bind).get_indexes("audit_log")}
    for name, _column_type in reversed(COLUMNS):
        index_name = f"ix_audit_log_{name}"
        if index_name in existing_indexes:
            op.drop_index(index_name, table_name="audit_log")
    for name, _column_type in reversed(COLUMNS):
        if name in existing_columns:
            op.drop_column("audit_log", name)


COLUMNS = (
    ("agent_run_id", sa.String(length=36)),
    ("tool_call_id", sa.String(length=120)),
    ("source_system", sa.String(length=80)),
    ("hitl_token_hash", sa.String(length=120)),
    ("status", sa.String(length=40)),
    ("external_request_id", sa.String(length=120)),
    ("external_response_id", sa.String(length=120)),
)
