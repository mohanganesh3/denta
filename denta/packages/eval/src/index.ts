export const requiredSuites = [
  "correctness_30",
  "grounding_probe",
  "counterfactual",
  "multi_hop",
  "typos_and_paraphrase",
  "prompt_injection",
  "tool_appropriateness",
  "hitl_correctness",
  "refusal",
  "streaming_real",
  "tool_calling_real",
  "latency_voice",
  "thinking_probe"
] as const;

export type RequiredSuite = (typeof requiredSuites)[number];
