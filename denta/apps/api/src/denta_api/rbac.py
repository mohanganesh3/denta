import casbin

MODEL_TEXT = """
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
m = r.sub == p.sub && keyMatch(r.obj, p.obj) && regexMatch(r.act, p.act)
"""

POLICIES = (
    ("owner", "claims", "read|post|appeal"),
    ("owner", "appointments", "read|reschedule"),
    ("owner", "recall", "read|assign"),
    ("owner", "communications", "read|draft"),
    ("office_manager", "claims", "read|post|appeal"),
    ("office_manager", "appointments", "read|reschedule"),
    ("office_manager", "recall", "read|assign"),
    ("office_manager", "communications", "read|draft"),
    ("biller", "claims", "read|post|appeal"),
    ("dentist", "claims", "read"),
    ("hygienist", "claims", "read"),
    ("front_desk", "claims", "read"),
    ("front_desk", "appointments", "read|reschedule"),
    ("front_desk", "recall", "read|assign"),
    ("front_desk", "communications", "read|draft"),
    ("treatment_coordinator", "claims", "read"),
    ("treatment_coordinator", "recall", "read|assign"),
    ("treatment_coordinator", "communications", "read|draft"),
)


def build_enforcer() -> casbin.Enforcer:
    model = casbin.Model()
    model.load_model_from_text(MODEL_TEXT)
    enforcer = casbin.Enforcer(model)
    for subject, resource, action in POLICIES:
        enforcer.add_policy(subject, resource, action)
    return enforcer


def role_allowed(roles: list[str], resource: str, action: str) -> bool:
    enforcer = build_enforcer()
    return any(enforcer.enforce(role, resource, action) for role in roles)
