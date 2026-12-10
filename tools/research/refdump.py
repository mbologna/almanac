import sys, json
from datetime import datetime
from zoneinfo import ZoneInfo
sys.path.insert(0, sys.argv[1]); sys.path.insert(0, sys.argv[2])
from tests.fixtures.reference_locations import all_locations
from tests.fixtures.astronomical_reference_data import get_equinoxes_solstices, get_moon_phases_2026, date_to_timestamp
from sunrise_sunset_calendar.astronomy import sun_events, moon_phases_between, calculate_equinox_solstice, moon_rise_set
from sunrise_sunset_calendar.place import Place
from sunrise_sunset_calendar.clock import LocalDate, use_zone
ZONES = {"bergamo": "Europe/Rome", "tromso": "Europe/Oslo", "quito": "America/Guayaquil", "sydney": "Australia/Sydney", "reykjavik": "Atlantic/Reykjavik"}
FIELD = {"sunrise": "sunrise", "sunset": "sunset", "solar_noon": "solar_noon",
  "civil_dawn_start": "civil_begin", "civil_dawn_end": "sunrise", "civil_dusk_start": "sunset", "civil_dusk_end": "civil_end",
  "nautical_dawn_start": "nautical_begin", "nautical_dawn_end": "civil_begin", "nautical_dusk_start": "civil_end", "nautical_dusk_end": "nautical_end",
  "astronomical_dawn_start": "astro_begin", "astronomical_dawn_end": "nautical_begin", "astronomical_dusk_start": "nautical_end", "astronomical_dusk_end": "astro_end",
  "night_end": "astro_begin", "night_start": "astro_end"}
cases = []
for key, loc in all_locations().items():
    tz = ZoneInfo(ZONES[key]); place = Place(loc["lat"], loc["lon"])
    for date, ref in loc["reference_dates"].items():
        day = LocalDate(datetime.fromisoformat(date), tz)
        with use_zone(ZONES[key]):
            ev = sun_events(day, place)
        for f, v in ref.items():
            if f in FIELD:
                exp = None if v is None else int(datetime.fromisoformat(f"{date}T{v}").replace(tzinfo=tz).timestamp())
                cases.append({"group": "sun (timeanddate/NOAA)", "place": loc["name"].split(",")[0], "lat": loc["lat"], "lon": loc["lon"], "date": date, "start": day.ts, "end": day.add_days(1).ts,
                              "field": f, "event": FIELD[f], "expected": exp, "old": ev[FIELD[f]], "tol": 60})
            elif f == "daylight_duration_seconds":
                cases.append({"group": "day length", "place": loc["name"].split(",")[0], "lat": loc["lat"], "lon": loc["lon"], "date": date, "start": day.ts, "end": day.add_days(1).ts,
                              "field": f, "event": "daylength", "expected": v, "old": round(ev["daylength_h"] * 3600), "tol": 120})
seasons = []
for y, evs in get_equinoxes_solstices().items():
    old = calculate_equinox_solstice(y)
    for k, s in evs.items():
        seasons.append({"year": y, "event": k, "expected": date_to_timestamp(s), "old": old[k]})
phases = []
t0, t1 = int(datetime(2025, 12, 20).timestamp()), int(datetime(2027, 1, 10).timestamp())
oldph = moon_phases_between(t0, t1)
for p in get_moon_phases_2026():
    e = date_to_timestamp(p["date"] if "date" in p else p["datetime"]); name = p.get("phase") or p.get("name")
    o = min(oldph, key=lambda q: abs(q["timestamp"] - e))
    phases.append({"name": name, "expected": e, "old": o["timestamp"]})
usno = [(41.9028, 12.4964, "Etc/GMT-1", "2026-11-15", [("rise", "12:12"), ("set", "21:45")], "Rome waxing crescent"),
        (41.9028, 12.4964, "Etc/GMT-1", "2026-11-20", [("set", "02:04"), ("rise", "14:06")], "Rome waxing gibbous"),
        (41.9028, 12.4964, "Etc/GMT-1", "2026-11-24", [("set", "07:05"), ("rise", "16:13")], "Rome full moon"),
        (41.9028, 12.4964, "Etc/GMT-1", "2026-11-28", [("set", "11:14"), ("rise", "20:53")], "Rome waning gibbous"),
        (-33.8688, 151.2093, "Etc/GMT-10", "2027-06-10", [("rise", "11:19"), ("set", "22:56")], "Sydney"),
        (69.65, 18.96, "Etc/GMT-1", "2027-01-20", [], "Tromso, moon up all day")]
moon = []
for lat, lon, zone, date, exp, label in usno:
    tz = ZoneInfo(zone); start = int(datetime.fromisoformat(date).replace(tzinfo=tz).timestamp())
    with use_zone(zone):
        old = moon_rise_set(start, start + 86400, Place(lat, lon))["events"]
    moon.append({"label": label, "lat": lat, "lon": lon, "start": start, "expected": [[k, int(datetime.fromisoformat(f"{date}T{t}").replace(tzinfo=tz).timestamp())] for k, t in exp], "old": [[k, t] for k, t in old]})
json.dump({"cases": cases, "seasons": seasons, "phases": phases, "moon": moon}, open(sys.argv[3], "w"))
print(len(cases), "sun cases,", len(seasons), "seasons,", len(phases), "phases,", len(moon), "moon cases")
