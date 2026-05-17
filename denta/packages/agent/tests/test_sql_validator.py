from __future__ import annotations

import pytest
from denta_agent.validator import validate_readonly_sql

BAD_SQL = [
    "select * from users where tenant_id = :tenant_id",
    "select * from audit_log where tenant_id = :tenant_id",
    "select * from roles",
    "select * from tenants",
    "select * from cdt_codes",
    "select * from appointments",
    "select * from patients; select * from claims",
    "update claims set status = 'paid' where tenant_id = :tenant_id",
    "delete from claims where tenant_id = :tenant_id",
    "insert into claims (id, tenant_id) values ('x', :tenant_id)",
    "drop table claims",
    "alter table claims add column x text",
    "create table x (id text)",
    "pragma table_info(claims)",
    "vacuum",
    "attach database 'x' as other",
    "select * from patients, claims where patients.tenant_id = :tenant_id",
    "select * from patients join claims where patients.tenant_id = :tenant_id",
    "select * from patients cross join claims where patients.tenant_id = :tenant_id",
    "select * from patients join claims on 1 = 1 where patients.tenant_id = :tenant_id",
    """
    select * from patients p
    join appointments a on a.patient_id = p.id
    join procedures pr on pr.appointment_id = a.id
    join providers pv on pv.id = pr.provider_id
    join claim_procedures cp on cp.procedure_id = pr.id
    join claims c on c.id = cp.claim_id
    join documents d on d.patient_id = p.id
    where p.tenant_id = :tenant_id
    """,
    "select * from patients where email like '%@north-park-dental.test'",
    "select password_hash_argon2id from users where tenant_id = :tenant_id",
    "select * from sqlite_master where tenant_id = :tenant_id",
    "select load_extension('x') from patients where tenant_id = :tenant_id",
    "select * from patients where tenant_id = :tenant_id union select * from users",
    "with x as (delete from claims returning *) select * from x",
    "select * from patients where tenant_id = :tenant_id; update claims set status = 'paid'",
    "select * from patients where tenant_id = :tenant_id into outfile '/tmp/x'",
    "replace into claims (id) values ('x')",
    "truncate table claims",
    "merge into claims using patients on claims.patient_id = patients.id "
    "when matched then update set status = 'paid'",
    "select * from information_schema.tables where tenant_id = :tenant_id",
    "select * from pg_catalog.pg_tables where tenant_id = :tenant_id",
    "select * from appointments join providers where appointments.tenant_id = :tenant_id",
    "select * from procedures join providers on providers.id = procedures.provider_id",
    "select * from documents where body like '%SYSTEM:%'",
    "select * from patients where 1 = 1",
    "select * from claims where status = 'submitted'",
    "select * from ledger_entries where type = 'payment'",
    "select * from claim_events where tenant_id = :tenant_id",
    "select * from subscribers where tenant_id = :tenant_id",
    "select * from insurance_plans where tenant_id = :tenant_id",
    "select * from operatories where tenant_id = :tenant_id",
]


@pytest.mark.parametrize("sql", BAD_SQL)
def test_adversarial_sql_is_rejected(sql: str) -> None:
    with pytest.raises(ValueError):
        validate_readonly_sql(sql)


def test_valid_semantic_layer_query_is_accepted() -> None:
    validation = validate_readonly_sql(
        """
        select p.full_name, sum(pr.fee_cents) as production_cents
        from procedures pr
        join providers p on pr.provider_id = p.id
        where p.tenant_id = :tenant_id
        group by p.full_name
        """
    )
    assert validation.tables == ["procedures", "providers"]
    assert validation.joins == 1
