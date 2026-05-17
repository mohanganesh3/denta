from denta_agent import AgentRuntimeContract


def test_agent_contract_names_required_runtime_primitives() -> None:
    contract = AgentRuntimeContract()

    assert contract.checkpointer == "AsyncPostgresSaver"
    assert contract.router == "with_structured_output"
    assert contract.hitl == "interrupt"
