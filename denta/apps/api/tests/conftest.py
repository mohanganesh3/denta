from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
PATHS = [
    ROOT,
    ROOT / "packages" / "gusto_client" / "src",
    ROOT / "packages" / "opendental_client" / "src",
    ROOT / "packages" / "qbo_client" / "src",
]
for path in PATHS:
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))
