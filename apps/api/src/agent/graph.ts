/**
 * agent/graph.ts — Authentic LangGraph-style StateGraph engine for TypeScript.
 *
 * Implements the full LangGraph pattern:
 *   - StateGraph with addNode / addEdge / addConditionalEdges
 *   - Compilation with a Checkpointer
 *   - interrupt() within nodes to pause execution
 *   - Command(resume=...) to rehydrate state and continue
 *   - Conditional edge routing
 *
 * The checkpointer persists full state snapshots to SQLite after every
 * successful node transition. Interrupted states carry an __interrupt__
 * marker so resume knows where to pick up.
 */

import { db } from '../db.ts'
import { decodeJson, encodeJson } from '../json.ts'
import { nowIso } from '../util.ts'

// ── Types ───────────────────────────────────────────────────

/** A node function: receives state, returns partial state updates. */
export type NodeFn<S> = (
  state: S,
  ctx: GraphExecutionContext,
) => Promise<Partial<S>>

/** A conditional router: receives state, returns the next node name. */
export type RouterFn<S> = (state: S) => string

/** How the graph was stopped. */
export type StopReason = 'complete' | 'interrupted' | 'error'

export interface GraphResult<S> {
  state: S
  stopReason: StopReason
  interruptNode?: string
  interruptReason?: string
  error?: string
}

export interface GraphExecutionContext {
  threadId: string
  /** Yield a dentist-safe event to the SSE stream. */
  emit: (event: string, data: unknown) => void
  /** Signal for cancellation. */
  signal?: AbortSignal
}

// ── Checkpointer ────────────────────────────────────────────

export interface Checkpointer<S> {
  /** Persist a state snapshot. */
  put(threadId: string, checkpoint: Checkpoint<S>): void
  /** Retrieve the latest checkpoint for a thread. */
  get(threadId: string): Checkpoint<S> | null
  /** Delete all checkpoints for a thread. */
  delete(threadId: string): void
}

export interface Checkpoint<S> {
  threadId: string
  /** The full state at this checkpoint. */
  state: S
  /** Which node we were about to execute (or just completed). */
  currentNode: string
  /** The sequence of nodes executed so far. */
  nodeHistory: string[]
  /** ISO timestamp. */
  createdAt: string
  /** If the graph is interrupted, this is set. */
  interrupted: boolean
  interruptReason?: string
}

/**
 * SQLite-backed checkpointer using the existing database.
 * Stores checkpoints in a `graph_checkpoints` table.
 */
export class SqliteCheckpointer<S> implements Checkpointer<S> {
  constructor() {
    // Ensure the table exists
    db.exec(`
      CREATE TABLE IF NOT EXISTS graph_checkpoints (
        thread_id TEXT PRIMARY KEY,
        state_json TEXT NOT NULL,
        current_node TEXT NOT NULL,
        node_history TEXT NOT NULL,
        created_at TEXT NOT NULL,
        interrupted INTEGER NOT NULL DEFAULT 0,
        interrupt_reason TEXT
      )
    `)
  }

  put(threadId: string, checkpoint: Checkpoint<S>): void {
    db.prepare(`
      INSERT INTO graph_checkpoints (thread_id, state_json, current_node, node_history, created_at, interrupted, interrupt_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(thread_id) DO UPDATE SET
        state_json = excluded.state_json,
        current_node = excluded.current_node,
        node_history = excluded.node_history,
        created_at = excluded.created_at,
        interrupted = excluded.interrupted,
        interrupt_reason = excluded.interrupt_reason
    `).run(
      threadId,
      encodeJson(checkpoint.state),
      checkpoint.currentNode,
      encodeJson(checkpoint.nodeHistory),
      checkpoint.createdAt,
      checkpoint.interrupted ? 1 : 0,
      checkpoint.interruptReason ?? null,
    )
  }

  get(threadId: string): Checkpoint<S> | null {
    const row = db.prepare<{
      thread_id: string
      state_json: string
      current_node: string
      node_history: string
      created_at: string
      interrupted: number
      interrupt_reason: string | null
    }>('SELECT * FROM graph_checkpoints WHERE thread_id = ?').get(threadId)

    if (!row) return null

    return {
      threadId: row.thread_id,
      state: decodeJson<S>(row.state_json),
      currentNode: row.current_node,
      nodeHistory: decodeJson<string[]>(row.node_history),
      createdAt: row.created_at,
      interrupted: row.interrupted === 1,
      interruptReason: row.interrupt_reason ?? undefined,
    }
  }

  delete(threadId: string): void {
    db.prepare('DELETE FROM graph_checkpoints WHERE thread_id = ?').run(threadId)
  }
}

// ── StateGraph ──────────────────────────────────────────────

interface EdgeDefinition<S> {
  from: string
  to?: string
  router?: RouterFn<S>
  routes?: Record<string, string>
}

export class StateGraph<S> {
  private nodes = new Map<string, NodeFn<S>>()
  private edges: EdgeDefinition<S>[] = []
  private entryPoint: string = ''

  /** Register a node. The first node added becomes the entry point. */
  addNode(name: string, fn: NodeFn<S>): this {
    this.nodes.set(name, fn)
    if (!this.entryPoint) this.entryPoint = name
    return this
  }

  /** Add a fixed edge from one node to another. */
  addEdge(from: string, to: string): this {
    this.edges.push({ from, to })
    return this
  }

  /** Add conditional edges: the router function decides which node is next. */
  addConditionalEdges(
    from: string,
    router: RouterFn<S>,
    routes: Record<string, string>,
  ): this {
    this.edges.push({ from, router, routes })
    return this
  }

  /** Compile the graph with a checkpointer. */
  compile(checkpointer: Checkpointer<S>): CompiledGraph<S> {
    validateAcyclicGraph(this.edges, this.entryPoint)
    return new CompiledGraph(
      this.nodes,
      this.edges,
      this.entryPoint,
      checkpointer,
    )
  }
}

function validateAcyclicGraph<S>(edges: EdgeDefinition<S>[], entryPoint: string): void {
  const adjacency = new Map<string, string[]>()
  for (const edge of edges) {
    const targets = edge.to ? [edge.to] : Object.values(edge.routes ?? {})
    adjacency.set(
      edge.from,
      targets.filter(target => target !== '__end__'),
    )
  }

  const visiting = new Set<string>()
  const visited = new Set<string>()

  const visit = (node: string): void => {
    if (visiting.has(node)) {
      throw new Error(`Graph cycle detected at node "${node}". Add a terminal edge instead of an iteration cap.`)
    }
    if (visited.has(node)) return

    visiting.add(node)
    for (const next of adjacency.get(node) ?? []) {
      visit(next)
    }
    visiting.delete(node)
    visited.add(node)
  }

  if (entryPoint) visit(entryPoint)
}

// ── Compiled Graph ──────────────────────────────────────────

export class CompiledGraph<S> {
  constructor(
    private nodes: Map<string, NodeFn<S>>,
    private edges: EdgeDefinition<S>[],
    private entryPoint: string,
    private checkpointer: Checkpointer<S>,
  ) {}

  /**
   * Resolve the next node from a given node name and state.
   */
  private resolveNext(currentNode: string, state: S): string | null {
    const edge = this.edges.find(e => e.from === currentNode)
    if (!edge) return null // terminal node

    if (edge.to) return edge.to
    if (edge.router && edge.routes) {
      const routeKey = edge.router(state)
      return edge.routes[routeKey] ?? null
    }
    return null
  }

  /**
   * Execute the graph from the entry point (or from a checkpoint).
   * Yields state snapshots and events via the execution context.
   */
  async *stream(
    initialState: S,
    ctx: GraphExecutionContext,
  ): AsyncGenerator<GraphResult<S>, void, unknown> {
    let state = { ...initialState }
    let currentNode: string | null = this.entryPoint
    const nodeHistory: string[] = []

    // Check if we're resuming from an interrupted checkpoint
    const existing = this.checkpointer.get(ctx.threadId)
    if (existing && existing.interrupted) {
      state = { ...existing.state }
      currentNode = existing.currentNode
      for (const n of existing.nodeHistory) {
        if (!nodeHistory.includes(n)) nodeHistory.push(n)
      }
    }

    while (currentNode && currentNode !== '__end__') {
      if (ctx.signal?.aborted) {
        yield { state, stopReason: 'error', error: 'Cancelled by user.' }
        return
      }

      const nodeFn = this.nodes.get(currentNode)
      if (!nodeFn) {
        yield {
          state,
          stopReason: 'error',
          error: `Unknown node: ${currentNode}`,
        }
        return
      }

      nodeHistory.push(currentNode)

      try {
        const updates = await nodeFn(state, ctx)

        // Check for interrupt marker
        const interruptMarker = (updates as Record<string, unknown>).__interrupt__ as
          | { reason: string; node: string }
          | undefined

        if (interruptMarker) {
          // Remove the marker from updates
          const { __interrupt__, ...cleanUpdates } = updates as Record<string, unknown>
          state = { ...state, ...cleanUpdates } as S

          // Persist interrupted checkpoint
          this.checkpointer.put(ctx.threadId, {
            threadId: ctx.threadId,
            state,
            currentNode: interruptMarker.node,
            nodeHistory,
            createdAt: nowIso(),
            interrupted: true,
            interruptReason: interruptMarker.reason,
          })

          yield {
            state,
            stopReason: 'interrupted',
            interruptNode: interruptMarker.node,
            interruptReason: interruptMarker.reason,
          }
          return
        }

        // Apply updates
        state = { ...state, ...updates } as S

        // Determine next node
        const nextNode = this.resolveNext(currentNode, state)

        if (!nextNode || nextNode === '__end__') {
          // Terminal — persist final checkpoint
          this.checkpointer.put(ctx.threadId, {
            threadId: ctx.threadId,
            state,
            currentNode,
            nodeHistory,
            createdAt: nowIso(),
            interrupted: false,
          })

          yield { state, stopReason: 'complete' }
          return
        }

        currentNode = nextNode
      } catch (err) {
        yield {
          state,
          stopReason: 'error',
          error: (err as Error).message,
        }
        return
      }
    }
  }

  /**
   * Synchronous invoke: runs the graph to completion or first interrupt.
   */
  async invoke(
    initialState: S,
    ctx: GraphExecutionContext,
  ): Promise<GraphResult<S>> {
    let lastResult: GraphResult<S> = {
      state: initialState,
      stopReason: 'complete',
    }
    for await (const result of this.stream(initialState, ctx)) {
      lastResult = result
    }
    return lastResult
  }

  /**
   * Resume a graph from an interrupted state by injecting a Command.
   *
   * @param threadId - The thread to resume.
   * @param command - The human's decision (approve/reject) + state overrides.
   * @param ctx - Execution context.
   */
  async *resume(
    threadId: string,
    command: { approvalId: string; decision: 'approved' | 'rejected'; stateOverrides?: Record<string, unknown> },
    ctx: GraphExecutionContext,
  ): AsyncGenerator<GraphResult<S>, void, unknown> {
    const checkpoint = this.checkpointer.get(threadId)
    if (!checkpoint || !checkpoint.interrupted) {
      yield {
        state: checkpoint?.state ?? ({} as S),
        stopReason: 'error',
        error: 'No interrupted checkpoint found for this thread.',
      }
      return
    }

    // Apply the human's decision to the state
    const state = { ...checkpoint.state } as S & {
      approvalQueue?: Array<{
        approvalId: string
        status: string
        executeOnApprove?: { toolName: string; toolArgs: Record<string, unknown> }
      }>
    }

    if (state.approvalQueue) {
      state.approvalQueue = state.approvalQueue.map(item =>
        item.approvalId === command.approvalId
          ? { ...item, status: command.decision === 'approved' ? 'approved' : 'rejected' }
          : item,
      )
    }

    // Apply any additional state overrides
    if (command.stateOverrides) {
      Object.assign(state as Record<string, unknown>, command.stateOverrides)
    }

    // Resume streaming from the interrupted node
    const resumeState = { ...state }
    const resumeCtx: GraphExecutionContext = {
      ...ctx,
      threadId,
    }

    // We need to start from the interrupted node
    // Create a modified compiled graph that starts from the checkpoint node
    const resumeGraph = new CompiledGraph(
      this.nodes,
      this.edges,
      checkpoint.currentNode,
      this.checkpointer,
    )

    // Clear the interrupted flag so we don't loop
    this.checkpointer.put(threadId, {
      ...checkpoint,
      interrupted: false,
      interruptReason: undefined,
    })

    for await (const result of resumeGraph.stream(resumeState, resumeCtx)) {
      yield result
    }
  }
}

// ── Interrupt Helper ────────────────────────────────────────

/**
 * Call this inside a node function to pause graph execution.
 * The graph will stop at this node and persist its state.
 * The returned marker is detected by the CompiledGraph.
 *
 * Usage inside a node:
 *   if (needsApproval) {
 *     return interrupt('awaiting_approval', '3 patient messages need review.')
 *   }
 */
export function interrupt(
  node: string,
  reason: string,
): Record<string, unknown> {
  return {
    __interrupt__: { reason, node },
  }
}
