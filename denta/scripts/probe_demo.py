from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from imageio_ffmpeg import get_ffmpeg_exe


def main() -> int:
    movie_path = Path(sys.argv[1] if len(sys.argv) > 1 else "dist/demo.mp4")
    if not movie_path.exists():
        raise SystemExit(f"demo probe: missing {movie_path}")
    duration = movie_duration(movie_path)
    if duration < 175 or duration > 185:
        raise SystemExit(f"demo probe: duration {duration:.3f}s outside 3:00 +/- 5s")
    print(f"demo probe: green; duration={duration:.3f}s")
    return 0


def movie_duration(movie_path: Path) -> float:
    result = subprocess.run(
        [get_ffmpeg_exe(), "-i", str(movie_path)],
        capture_output=True,
        text=True,
    )
    output = result.stderr + result.stdout
    marker = "Duration:"
    if marker not in output:
        raise SystemExit("demo probe: duration unavailable")
    duration_text = output.split(marker, 1)[1].split(",", 1)[0].strip()
    hours, minutes, seconds = duration_text.split(":")
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)


if __name__ == "__main__":
    raise SystemExit(main())
