"""goal 8 agent read role

Revision ID: 0002_goal_8
Revises: 0001_goal_2
Create Date: 2026-05-17 00:00:00.000000
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0002_goal_8"
down_revision: str | None = "0001_goal_2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

READ_TABLES = (
    "appointments",
    "patients",
    "procedures",
    "providers",
    "ledger_entries",
    "claims",
    "claim_procedures",
    "documents",
)


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    op.execute(
        """
        do $$
        begin
          if not exists (select 1 from pg_roles where rolname = 'agent_read') then
            create role agent_read login password 'denta';
          end if;
        end
        $$;
        """
    )
    for table in READ_TABLES:
        op.execute(f"grant select on table {table} to agent_read")
    op.execute("alter default privileges in schema public grant select on tables to agent_read")


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    op.execute("alter default privileges in schema public revoke select on tables from agent_read")
    for table in READ_TABLES:
        op.execute(f"revoke all privileges on table {table} from agent_read")
    op.execute("drop role if exists agent_read")
