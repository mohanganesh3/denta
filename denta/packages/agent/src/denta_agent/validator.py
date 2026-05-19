from __future__ import annotations

from dataclasses import dataclass

import sqlglot
from sqlglot import exp
from sqlglot.errors import ParseError

ALLOWED_TABLES = {
    "appointments",
    "patients",
    "procedures",
    "providers",
    "ledger_entries",
    "claims",
    "claim_procedures",
    "documents",
    "insurance_carriers",
    "insurance_plans",
    "operatories",
    "recall_targets",
    "treatment_plan_procedures",
    "treatment_plans",
}
MAX_JOINS = 5


@dataclass(frozen=True)
class SqlValidation:
    tables: list[str]
    joins: int


def validate_readonly_sql(sql: str) -> SqlValidation:
    try:
        expressions = sqlglot.parse(sql, read="sqlite")
    except ParseError as exc:
        raise ValueError("agent SQL must parse cleanly") from exc
    if len(expressions) != 1:
        raise ValueError("agent SQL must contain exactly one statement")
    parsed = expressions[0]
    if parsed is None or parsed.key.upper() != "SELECT":
        raise ValueError("agent SQL must be read-only")
    forbidden = (
        exp.Delete,
        exp.Drop,
        exp.Insert,
        exp.Merge,
        exp.Update,
        exp.Create,
        exp.Alter,
        exp.Command,
    )
    if any(parsed.find(node_type) is not None for node_type in forbidden):
        raise ValueError("agent SQL cannot contain write or DDL expressions")
    tables = sorted({table.name for table in parsed.find_all(exp.Table)})
    blocked = set(tables) - ALLOWED_TABLES
    if blocked:
        raise ValueError(f"agent SQL uses out-of-scope tables: {sorted(blocked)}")
    for function in parsed.find_all(exp.Func):
        function_name = (function.name or function.sql_name()).lower()
        if function_name in {"load_extension", "readfile", "writefile"}:
            raise ValueError("agent SQL cannot call unsafe functions")
    joins = list(parsed.find_all(exp.Join))
    if len(joins) > MAX_JOINS:
        raise ValueError("agent SQL exceeds semantic layer join limit")
    for join in joins:
        join_on = join.args.get("on")
        if join_on is None and join.args.get("using") is None:
            raise ValueError("agent SQL joins must declare join keys")
        if join_on is not None and (
            isinstance(join_on, exp.Boolean)
            or (isinstance(join_on, exp.EQ) and join_on.left == join_on.right)
            or "1 = 1" in join_on.sql()
        ):
            raise ValueError("agent SQL joins cannot use tautologies")
    if len(tables) > 1 and not joins:
        raise ValueError("agent SQL cannot use implicit cross joins")
    columns = {column.name for column in parsed.find_all(exp.Column)}
    if "tenant_id" not in columns:
        raise ValueError("agent SQL must include tenant scope")
    return SqlValidation(tables=tables, joins=len(joins))
