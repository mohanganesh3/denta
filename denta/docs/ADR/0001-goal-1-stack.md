# ADR 0001: Goal 1 Stack Boundary

## Status
Accepted

## Context
Goal 1 needs a runnable monorepo scaffold before the dental data model, agent graph, and UI surfaces are implemented.

## Decision
Use pnpm workspaces for the web and TypeScript packages, uv workspaces for FastAPI and the agent package, Docker Compose for local dependencies, and root Make targets for the required build loop.

## Consequences
Later goals can add schema, agent, and UI behavior without changing the repository layout.
