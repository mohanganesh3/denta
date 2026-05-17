export interface ToolFunction {
  name: string
  description: string
  parameters: Record<string, unknown>
}

export interface ToolDef {
  type: 'function'
  function: ToolFunction
}
