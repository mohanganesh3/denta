from __future__ import annotations

from pathlib import Path


def main() -> int:
    suites = sorted(Path("packages/eval/suites").glob("*.yaml"))
    required = {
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
        "thinking_probe",
    }
    names = {path.stem for path in suites}
    missing = required - names
    if missing:
        raise SystemExit(f"missing eval suites: {', '.join(sorted(missing))}")
    print(f"eval scaffold: {len(suites)} suites registered")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
