import { settings } from '../settings.ts'
import { type Checkpointer, SqliteCheckpointer } from './graph.ts'

let singleton: Checkpointer<unknown> | null = null

export async function getCheckpointer<S>(): Promise<Checkpointer<S>> {
  if (process.env.POSTGRES_URI) {
    throw new Error('POSTGRES_URI is configured, but this TypeScript compatibility layer has no Postgres checkpointer dependency installed yet.')
  }

  if (!singleton) {
    singleton = new SqliteCheckpointer<unknown>()
  }

  return singleton as Checkpointer<S>
}

export function checkpointerMode(): 'sqlite' | 'postgres-unavailable' {
  return process.env.POSTGRES_URI ? 'postgres-unavailable' : 'sqlite'
}

export function checkpointLocation(): string {
  return settings.dbPath
}
