"""Exports the reference values almanac's tests reuse from sunrise-sunset-calendar and day-of-year-calendar.

Run once, while the old repositories still exist, from the old project's environment:

    uv run --project ~/Code/sunrise-sunset-calendar python tools/export-reference.py \
        ~/Code/sunrise-sunset-calendar ~/Code/day-of-year-calendar

Writes into test/fixtures/:
- old-events.json.gz: every timed event boundary the old feed recorded for its 46 golden places
  (every 7th day of the default window), with the place, its zone and its coordinates;
- old-facts.json: the date of every all-day fact (sunsets start getting later, meteorological
  seasons, polar day and night...) for the same places;
- accuracy.json: the old accuracy suites' expected values (equinoxes and solstices 2024-2030,
  moonrise and moonset from the US Naval Observatory);
- widths.json: the union of both projects' macOS character width tables;
- progress.json.gz: each date's title and description from day-of-year-calendar's golden feeds.
"""

from __future__ import annotations

import gzip
import io
import json
import re
import sys
import tarfile
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "test/fixtures"
TIMED = (
    "morning-astronomical-twilight",
    "morning-nautical-twilight",
    "morning-civil-twilight",
    "daylight",
    "evening-civil-twilight",
    "evening-nautical-twilight",
    "evening-astronomical-twilight",
    "night",
)
FACT = re.compile(r"^UID:([a-z-]+)-(\d{8})-", re.M)


def utc(stamp: str) -> int:
    from datetime import UTC, datetime

    return int(datetime.strptime(stamp, "%Y%m%dT%H%M%SZ").replace(tzinfo=UTC).timestamp())


def corpus(old: Path) -> tuple[list[dict], list[list]]:
    places, facts = [], []
    with tarfile.open(old / "tests/golden/corpus/full.tar.xz") as tar:
        for member in sorted(tar.getmembers(), key=lambda m: m.name):
            if not member.isfile():
                continue
            ics = tar.extractfile(member).read().decode().replace("\r\n ", "")
            name = member.name.split("/")[-1].removeprefix("full-")
            zone = re.search(r"^X-WR-TIMEZONE:(.+)$", ics, re.M).group(1).strip()
            lat, lon = re.search(r"UID:[a-z-]+-\d{8}-(-?[\d.]+)-(-?[\d.]+)@", ics).groups()
            events = []
            for block in ics.split("BEGIN:VEVENT")[1:]:
                uid = re.search(r"^UID:([a-z-]+?)-(\d{8})-", block, re.M)
                if not uid:
                    continue
                kind, date = uid.groups()
                start = re.search(r"^DTSTART:(\d{8}T\d{6}Z)", block, re.M)
                end = re.search(r"^DTEND:(\d{8}T\d{6}Z)", block, re.M)
                if kind in TIMED and start and end:
                    day = int(date[6:8]) + 31 * int(date[4:6])
                    if day % 7 == 0:
                        events.append([TIMED.index(kind), utc(start.group(1)), utc(end.group(1)), date])
                elif kind not in TIMED and kind != "week":
                    facts.append([name, kind, f"{date[:4]}-{date[4:6]}-{date[6:]}"])
            places.append({"name": name, "lat": float(lat), "lon": float(lon), "zone": zone, "events": events})
    return places, facts


def accuracy(old: Path) -> dict:
    sys.path.insert(0, str(old))
    from tests.fixtures.astronomical_reference_data import date_to_timestamp, get_equinoxes_solstices

    seasons = [
        [year, event, date_to_timestamp(when)]
        for year, events in get_equinoxes_solstices().items()
        for event, when in events.items()
    ]
    # tests/accuracy/test_moon_rise_set_accuracy.py, times from aa.usno.navy.mil (local, minute)
    moon = [
        [41.9028, 12.4964, "Etc/GMT-1", "2026-11-15", [["rise", "12:12"], ["set", "21:45"]]],
        [41.9028, 12.4964, "Etc/GMT-1", "2026-11-20", [["set", "02:04"], ["rise", "14:06"]]],
        [41.9028, 12.4964, "Etc/GMT-1", "2026-11-24", [["set", "07:05"], ["rise", "16:13"]]],
        [41.9028, 12.4964, "Etc/GMT-1", "2026-11-28", [["set", "11:14"], ["rise", "20:53"]]],
        [-33.8688, 151.2093, "Etc/GMT-10", "2027-06-10", [["rise", "11:19"], ["set", "22:56"]]],
        [69.65, 18.96, "Etc/GMT-1", "2027-01-20", []],
    ]
    return {
        "seasons": {"source": "timeanddate.com / USNO, UTC, minute", "events": seasons},
        "moonRiseSet": {"source": "aa.usno.navy.mil, local time, minute", "cases": moon},
    }


def widths(*tables: Path) -> dict:
    merged: dict[str, float] = {}
    digit = None
    for table in tables:
        scope: dict = {}
        exec(table.read_text(), scope)  # noqa: S102 - our own generated table
        merged.update(scope["WIDTHS"])
        digit = scope["DIGIT"]
    return {"font": "macOS system font, 15 pt, CoreText advances", "digit": digit, "widths": dict(sorted(merged.items()))}


def gz(text: str) -> bytes:
    buffer = io.BytesIO()
    with gzip.GzipFile(fileobj=buffer, mode="wb", mtime=0) as f:
        f.write(text.encode())
    return buffer.getvalue()


def progress(doy: Path) -> dict:
    """Each date's SUMMARY and DESCRIPTION across day-of-year-calendar's golden feeds."""

    def unescape(text: str) -> str:
        return text.replace("\\n", "\n").replace("\\,", ",").replace("\\;", ";").replace("\\\\", "\\")

    days: dict[str, list[str]] = {}
    for path in sorted((doy / "tests/fixtures/golden").glob("*.ics")):
        ics = re.sub(r"\r?\n[ \t]", "", path.read_text())
        for block in ics.split("BEGIN:VEVENT")[1:]:
            date = re.search(r"^DTSTART;VALUE=DATE:(\d{8})", block, re.M).group(1)
            summary = unescape(re.search(r"^SUMMARY:(.*?)\r?$", block, re.M).group(1))
            description = unescape(re.search(r"^DESCRIPTION:(.*?)\r?$", block, re.M).group(1))
            days[f"{date[:4]}-{date[4:6]}-{date[6:]}"] = [summary, description]
    return {"source": "day-of-year-calendar golden feeds (8 build dates)", "days": dict(sorted(days.items()))}


def main(old: Path, doy: Path) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    places, facts = corpus(old)
    raw = json.dumps({"source": "sunrise-sunset-calendar golden corpus (full), every 7th day", "places": places})
    (OUT / "old-events.json.gz").write_bytes(gz(raw))
    (OUT / "old-facts.json").write_text(json.dumps({"source": "sunrise-sunset-calendar golden corpus (full)", "facts": facts}) + "\n")
    (OUT / "accuracy.json").write_text(json.dumps(accuracy(old), indent=1) + "\n")
    (OUT / "widths.json").write_text(
        json.dumps(widths(old / "tests/golden/widths.py", doy / "tests/widths.py"), indent=1, ensure_ascii=False) + "\n"
    )
    (OUT / "progress.json.gz").write_bytes(gz(json.dumps(progress(doy), ensure_ascii=False)))
    events = sum(len(p["events"]) for p in places)
    print(f"{len(places)} places, {events} timed events, {len(facts)} facts; widths and progress fixtures copied")


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser(), Path(sys.argv[2]).expanduser())
