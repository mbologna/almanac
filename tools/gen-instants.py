# /// script
# requires-python = ">=3.12"
# dependencies = ["skyfield==1.54", "numpy"]
# ///
"""Writes src/sky/tables/instants.json: the moments that are the same everywhere on Earth.

Moon phases, the sun at each multiple of 45° of ecliptic longitude (equinoxes, solstices and the
cross-quarter days between them) and the greatest moment of each partial or total lunar eclipse,
2000 to November 2149, from NASA JPL's DE442 ephemeris through skyfield. Astronomy Engine puts the phases
about 35 seconds late, which shows at minute resolution, so almanac reads these instead.

The table is generated once and committed; DE442 does not change. Run it with the DE442 excerpt:

    uv run tools/gen-instants.py path/to/de442-1999-2150.bsp
"""

from __future__ import annotations

import json
import sys
from datetime import UTC, datetime
from pathlib import Path

import skyfield
from skyfield import almanac, eclipselib
from skyfield.api import load, load_file
from skyfield.framelib import ecliptic_frame
from skyfield.searchlib import find_discrete

START, END = (2000, 1, 1), (2149, 12, 1)


def unix(times) -> list[float]:
    # Tenths of a second, so a phase near a half minute rounds the way the ephemeris says
    return [round(t.utc_datetime().timestamp(), 1) for t in times]


def main(bsp: str, out: Path) -> None:
    ts = load.timescale()
    eph = load_file(bsp)
    t0, t1 = ts.utc(*START), ts.utc(*END)

    t, quarter = find_discrete(t0, t1, almanac.moon_phases(eph))
    phases = [[u, int(q)] for u, q in zip(unix(t), quarter, strict=True)]

    earth, sun = eph["earth"], eph["sun"]

    def octant(t):
        _, lon, _ = earth.at(t).observe(sun).apparent().frame_latlon(ecliptic_frame)
        return (lon.degrees // 45).astype(int) % 8

    octant.step_days = 30
    t, k = find_discrete(t0, t1, octant)
    octants = [[u, int(n)] for u, n in zip(unix(t), k, strict=True)]

    t, kinds, _ = eclipselib.lunar_eclipses(t0, t1, eph)
    eclipses = [[u, int(kind)] for u, kind in zip(unix(t), kinds, strict=True) if kind > 0]

    table = {
        "source": f"NASA JPL DE442 via skyfield {skyfield.__version__}",
        "generated": datetime.now(UTC).strftime("%Y-%m-%d"),
        "range": ["2000-01-01", "2149-11-30"],
        "phases": {"quarter": "0 new, 1 first quarter, 2 full, 3 last quarter", "events": phases},
        "octants": {
            "octant": "sun's apparent ecliptic longitude / 45°: 0 March equinox, 1, 2 June solstice, 3, "
            "4 September equinox, 5, 6 December solstice, 7",
            "events": octants,
        },
        "lunarEclipses": {"kind": "1 partial, 2 total (penumbral left out)", "events": eclipses},
    }
    out.write_text(json.dumps(table, separators=(",", ":")) + "\n")
    print(f"{out}: {len(phases)} phases, {len(octants)} octants, {len(eclipses)} lunar eclipses")


if __name__ == "__main__":
    main(sys.argv[1], Path(__file__).resolve().parent.parent / "src/sky/tables/instants.json")
