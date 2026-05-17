from __future__ import annotations

import argparse
import csv
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--seed", required=True, type=int)
    args = parser.parse_args()

    cdt_path = Path(__file__).resolve().parents[1] / "cdt-2026.csv"
    with cdt_path.open(newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))

    if not rows:
        raise SystemExit(
            "CDT 2026 rows are required before deterministic dental data can be generated."
        )

    print(f"seed={args.seed}; cdt_rows={len(rows)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
