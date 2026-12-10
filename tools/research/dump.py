import sys, json
from datetime import datetime
from zoneinfo import ZoneInfo
sys.path.insert(0, sys.argv[1])
from sunrise_sunset_calendar.astronomy import (sun_events, moon_rise_set, moon_phases_between, calculate_equinox_solstice,
    moon_illumination, moon_distance, moon_position, sun_position, lunar_eclipses_between)
from sunrise_sunset_calendar.place import Place
from sunrise_sunset_calendar.clock import LocalDate, use_zone
LOCS = [("Bergamo",45.69,9.67,"Europe/Rome",0),("Bergamo, 100 m up",45.69,9.67,"Europe/Rome",100),
        ("Quito",-0.18,-78.47,"America/Guayaquil",0),("Sydney",-33.87,151.21,"Australia/Sydney",0),
        ("Tromso",69.65,18.96,"Europe/Oslo",0),("Longyearbyen",78.22,15.65,"Arctic/Longyearbyen",0)]
FIELDS = ["solar_noon","sunrise","sunset","civil_begin","civil_end","nautical_begin","nautical_end","astro_begin","astro_end","minus4_begin","minus4_end","plus6_begin","plus6_end"]
out = {"locs": [], "phases": [], "seasons": {}, "eclipses": [], "geo": []}
for name, lat, lon, tzn, elev in LOCS:
    tz = ZoneInfo(tzn); place = Place(lat, lon, elev); days = []
    with use_zone(tzn):
        for i in range(365):
            day = LocalDate(datetime(2026,1,1), tz).add_days(i)
            ev = sun_events(day, place)
            noon = day.ts + 43200
            sa, sz, _ = sun_position(noon, place); ma, mz, _ = moon_position(noon, place)
            days.append({"start": day.ts, "end": day.add_days(1).ts, **{f: ev[f] for f in FIELDS},
                "sunrise_az": ev["sunrise_azimuth"], "sunset_az": ev["sunset_azimuth"], "noon_elev": ev["noon_elevation"],
                "daylength_h": ev["daylength_h"], "polar": ev["polar"],
                "moon": moon_rise_set(day.ts, day.add_days(1).ts, place)["events"],
                "pos_t": noon, "sun_alt": sa, "sun_az": sz, "moon_alt": ma, "moon_az": mz})
    out["locs"].append({"name": name, "lat": lat, "lon": lon, "elev": elev, "days": days})
t0, t1 = int(datetime(2026,1,1).timestamp()), int(datetime(2031,1,1).timestamp())
out["phases"] = moon_phases_between(t0, t1)
out["seasons"] = {y: calculate_equinox_solstice(y) for y in range(2026, 2031)}
out["eclipses"] = lunar_eclipses_between(t0, int(datetime(2036,1,1).timestamp()))
for h in range(0, 365*24, 7):
    t = t0 + h*3600
    out["geo"].append({"t": t, "illum": moon_illumination(t), "dist": moon_distance(t)})
json.dump(out, open(sys.argv[2], "w"))
print("dumped")
