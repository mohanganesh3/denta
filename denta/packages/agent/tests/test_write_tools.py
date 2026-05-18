from __future__ import annotations

from denta_agent.write_tools import (
    WRITE_TOOL_ACTIONS,
    AppointmentAction,
    ClaimAction,
    PatientSmsAction,
    RecallAction,
)


def test_write_tool_contract_names_include_financial_actions() -> None:
    assert WRITE_TOOL_ACTIONS == {
        "assign_recall",
        "appointment_book",
        "draft_patient_sms",
        "mark_claim_appealed",
        "post_claim",
        "qbo_journalentry_create",
        "reschedule_appointment",
    }


def test_goal9_write_tool_payload_models() -> None:
    assert ClaimAction(claim_id="claim-1").claim_id == "claim-1"
    assert AppointmentAction(
        appointment_id="appointment-1",
        scheduled_start="2026-05-18T14:00:00-04:00",
    ).appointment_id == "appointment-1"
    assert RecallAction(recall_id="recall-1", assignee_user_id="user-1").recall_id == "recall-1"
    assert PatientSmsAction(patient_id="patient-1", body="Please call the office.").patient_id
