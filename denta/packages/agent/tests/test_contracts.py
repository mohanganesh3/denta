from collections.abc import AsyncIterator
from typing import get_args, get_origin, get_type_hints

from denta_agent import AgentRuntimeContract
from denta_agent.checkpointing import postgres_checkpointer
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver


def test_agent_contract_names_required_runtime_primitives() -> None:
    contract = AgentRuntimeContract()

    assert contract.checkpointer == "AsyncPostgresSaver"
    assert contract.router == "with_structured_output"
    assert contract.hitl == "interrupt"


def test_postgres_checkpointer_factory_uses_async_postgres_saver() -> None:
    return_type = get_type_hints(postgres_checkpointer)["return"]
    assert get_origin(return_type) is AsyncIterator
    assert get_args(return_type) == (AsyncPostgresSaver,)
