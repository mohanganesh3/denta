from __future__ import annotations

import pytest
from denta_agent.preview import (
    PreviewFeature,
    PreviewSourceSettings,
    build_practice_preview,
)


@pytest.mark.parametrize(
    "feature, expected_surface",
    [
        ("inventory", "InventoryHome"),
        ("inbound_voice", "InboundQueue"),
        ("payroll", "PayrollPreview"),
    ],
)
def test_preview_agent_uses_typed_preview_tools(
    feature: PreviewFeature,
    expected_surface: str,
) -> None:
    result = build_practice_preview(
        feature=feature,
        settings=PreviewSourceSettings(),
    )

    assert result.surface == expected_surface
    assert result.tool_trace == ["preview_explain", "preview_draft_workflow"]
    assert "I don't have" in result.honest_dialog
    assert "here's what I CAN do" in result.honest_dialog
    assert "wired up" in result.honest_dialog or "in our pipeline" in result.honest_dialog
    assert result.workflow_steps
    assert result.source_status


def test_preview_agent_does_not_claim_payroll_posting_with_demo_reads() -> None:
    result = build_practice_preview(
        feature="payroll",
        settings=PreviewSourceSettings(gusto_connected=True),
    )

    assert result.configured is True
    assert "payroll posting approval wired up yet" in result.honest_dialog
    assert any(item.state == "not_wired" for item in result.source_status)
