from __future__ import annotations

from typing import Any

import logfire

from denta_api.settings import Settings

_configured = False


def configure_observability(settings: Settings) -> None:
    global _configured
    if _configured or not settings.observability_enabled:
        return
    logfire.configure(
        console=False,
        environment=settings.observability_environment,
        inspect_arguments=False,
        send_to_logfire="if-token-present" if settings.logfire_token else False,
        service_name="denta-api",
        service_version="0.1.0",
        token=settings.logfire_token,
    )
    _configured = True


def emit_agent_event(name: str, **attributes: Any) -> None:
    logfire.info(f"denta.agent.{name}", event_name=name, **attributes)
