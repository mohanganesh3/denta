from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API_SRC = ROOT / "apps" / "api" / "src"
if str(API_SRC) not in sys.path:
    sys.path.insert(0, str(API_SRC))

from denta_api.models import AuditLog

REQUIRED_COLUMNS = {
    "action",
    "actor_user_id",
    "after",
    "agent_run_id",
    "before",
    "created_at",
    "external_request_id",
    "external_response_id",
    "hitl_token_hash",
    "resource_id",
    "resource_type",
    "source_system",
    "status",
    "tenant_id",
    "tool_call_id",
}


def main() -> int:
    columns = set(AuditLog.__table__.columns.keys())
    missing = sorted(REQUIRED_COLUMNS - columns)
    if missing:
        raise SystemExit(f"audit schema: missing {', '.join(missing)}")
    print("audit schema: green")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
