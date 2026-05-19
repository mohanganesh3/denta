from __future__ import annotations

from calendar import month_name
from datetime import UTC, datetime, timedelta
from typing import Literal

from pydantic import BaseModel, ConfigDict

WindowKind = Literal[
    "today",
    "tomorrow",
    "mtd",
    "last_month",
    "qtd",
    "last_quarter",
    "ytd",
    "trailing_days",
    "named_month",
]

DEMO_ANCHOR = datetime(2026, 5, 22, 9, 0, tzinfo=UTC)


class TimeWindow(BaseModel):
    model_config = ConfigDict(frozen=True)

    kind: WindowKind
    label: str
    start: datetime
    end: datetime
    window: str
    trailing_days: int | None = None


def extract_time_window(message: str, *, anchor: datetime | None = None) -> TimeWindow:
    """Extract the dental reporting window implied by a user message.

    Defaults to MTD because that is what office managers usually mean for
    production/collections unless the wording clearly points to today, quarter,
    year, or a trailing-day aging view.
    """

    current = ensure_utc(anchor or DEMO_ANCHOR)
    terms = tokenize(message)
    if "today" in terms or "daily" in terms:
        start = datetime(current.year, current.month, current.day, tzinfo=UTC)
        return TimeWindow(kind="today", label="today", start=start, end=start + timedelta(days=1), window="today")
    if "tomorrow" in terms:
        start = datetime(current.year, current.month, current.day, tzinfo=UTC) + timedelta(days=1)
        return TimeWindow(kind="tomorrow", label="tomorrow", start=start, end=start + timedelta(days=1), window="tomorrow")
    if "ytd" in terms or "year" in terms:
        start = datetime(current.year, 1, 1, tzinfo=UTC)
        return TimeWindow(kind="ytd", label="year to date", start=start, end=current + timedelta(seconds=1), window="ytd")
    if "last" in terms and "quarter" in terms:
        start, end = previous_quarter_bounds(current)
        return TimeWindow(kind="last_quarter", label="last quarter", start=start, end=end, window="last_quarter")
    if "qtd" in terms or "quarter" in terms:
        start = current_quarter_start(current)
        return TimeWindow(kind="qtd", label="quarter to date", start=start, end=current + timedelta(seconds=1), window="qtd")
    if "last" in terms and "month" in terms:
        start, end = previous_month_bounds(current)
        return TimeWindow(kind="last_month", label="last month", start=start, end=end, window="last_month")
    trailing = trailing_days(terms)
    if trailing is not None:
        return TimeWindow(
            end=current + timedelta(seconds=1),
            kind="trailing_days",
            label=f"last {trailing} days",
            start=current - timedelta(days=trailing),
            trailing_days=trailing,
            window=f"trailing_{trailing}d",
        )
    named = named_month(terms, current)
    if named is not None:
        start = datetime(current.year, named, 1, tzinfo=UTC)
        end = datetime(current.year + int(named == 12), 1 if named == 12 else named + 1, 1, tzinfo=UTC)
        return TimeWindow(kind="named_month", label=month_name[named], start=start, end=end, window="named_month")
    start = datetime(current.year, current.month, 1, tzinfo=UTC)
    return TimeWindow(kind="mtd", label="month to date", start=start, end=current + timedelta(seconds=1), window="mtd")


def current_quarter_start(value: datetime) -> datetime:
    month = ((value.month - 1) // 3) * 3 + 1
    return datetime(value.year, month, 1, tzinfo=UTC)


def previous_quarter_bounds(value: datetime) -> tuple[datetime, datetime]:
    current_start = current_quarter_start(value)
    previous_month = current_start.month - 3
    year = current_start.year
    if previous_month < 1:
        previous_month += 12
        year -= 1
    return datetime(year, previous_month, 1, tzinfo=UTC), current_start


def previous_month_bounds(value: datetime) -> tuple[datetime, datetime]:
    current_start = datetime(value.year, value.month, 1, tzinfo=UTC)
    if value.month == 1:
        return datetime(value.year - 1, 12, 1, tzinfo=UTC), current_start
    return datetime(value.year, value.month - 1, 1, tzinfo=UTC), current_start


def trailing_days(terms: list[str]) -> int | None:
    for index, term in enumerate(terms):
        if term.isdigit() and index + 1 < len(terms) and terms[index + 1] in {"day", "days"}:
            value = int(term)
            if 1 <= value <= 365:
                return value
        if term in {"sixty", "60"}:
            return 60
        if term in {"ninety", "90"}:
            return 90
        if term in {"thirty", "30"}:
            return 30
    return None


def named_month(terms: list[str], current: datetime) -> int | None:
    month_lookup = {month_name[index].lower(): index for index in range(1, 13)}
    for term in terms:
        if term in month_lookup:
            return month_lookup[term]
    return current.month if "january" in terms and current.month == 1 else None


def tokenize(text_value: str) -> list[str]:
    translation = str.maketrans({char: " " for char in ".,;:()[]{}<>\"'!?/\\|*_`~\n\t"})
    return text_value.lower().translate(translation).split()


def ensure_utc(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=UTC)

