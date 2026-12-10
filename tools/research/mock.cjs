const A = require('./astronomy.js');
const obs = new A.Observer(45.69, 9.67, 0);
const tz = 'Europe/Rome';
const f = t => t ? new Date(Math.round(t.date.getTime() / 60000) * 60000).toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }) : '—';
const d0 = A.MakeTime(new Date('2026-12-07T23:00:00Z')); // local midnight Dec 8
const R = (b, dir, s = d0) => A.SearchRiseSet(b, obs, dir, s, 1);
const alt = (dir, a, s = d0) => A.SearchAltitude(A.Body.Sun, obs, dir, s, 1, a);
const out = {
  sunrise: f(R(A.Body.Sun, +1)), sunset: f(R(A.Body.Sun, -1)), noon: f(A.SearchHourAngle(A.Body.Sun, obs, 0, d0).time),
  civil_dawn: f(alt(+1, -6)), civil_dusk: f(alt(-1, -6)), naut_dusk: f(alt(-1, -12)), astro_dusk: f(alt(-1, -18)),
  golden_pm_start: f(alt(-1, 6)), blue_pm: [f(alt(-1, -4)), f(alt(-1, -6))],
  astro_dawn_next: f(alt(+1, -18, d0.AddDays(1))), sunrise_next: f(R(A.Body.Sun, +1, d0.AddDays(1))),
  moonrise: f(R(A.Body.Moon, +1)), moonset: f(R(A.Body.Moon, -1)),
  moon_lit: (A.Illumination(A.Body.Moon, d0.AddDays(0.75)).phase_fraction * 100).toFixed(0),
};
const dusk = alt(-1, -6);
for (const b of [A.Body.Mercury, A.Body.Venus, A.Body.Mars, A.Body.Jupiter, A.Body.Saturn]) {
  const e = A.Equator(b, dusk, obs, true, true), h = A.Horizon(dusk, obs, e.ra, e.dec, 'normal');
  const rise = A.SearchRiseSet(b, obs, +1, dusk.AddDays(-0.5), 1), set = A.SearchRiseSet(b, obs, -1, dusk, 1);
  out[b] = `alt at dusk ${h.altitude.toFixed(0)}° az ${h.azimuth.toFixed(0)}°, rise ${f(rise)}, set ${f(set)}, mag ${A.Illumination(b, dusk).mag.toFixed(1)}`;
}
const nm = A.SearchMoonQuarter(d0); out.next_quarter = `${['New','First Q','Full','Last Q'][nm.quarter]} ${nm.time.date.toISOString()}`;
console.log(out);
