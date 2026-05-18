from functools import lru_cache
from pathlib import Path

import casbin


@lru_cache
def build_enforcer() -> casbin.Enforcer:
    package_dir = Path(__file__).resolve().parent
    return casbin.Enforcer(
        str(package_dir / "casbin_model.conf"),
        str(package_dir / "casbin_policy.csv"),
    )


def role_allowed(roles: list[str], resource: str, action: str) -> bool:
    enforcer = build_enforcer()
    return any(enforcer.enforce(role, resource, action) for role in roles)
