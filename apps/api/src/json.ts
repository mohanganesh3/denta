export function encodeJson(value: unknown): string {
  return JSON.stringify(value)
}

export function decodeJson<T>(text: string): T {
  return JSON.parse(text) as T
}
