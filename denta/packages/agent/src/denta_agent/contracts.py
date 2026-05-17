from pydantic import BaseModel, ConfigDict


class AgentRuntimeContract(BaseModel):
    model_config = ConfigDict(frozen=True)

    checkpointer: str = "AsyncPostgresSaver"
    router: str = "with_structured_output"
    hitl: str = "interrupt"
