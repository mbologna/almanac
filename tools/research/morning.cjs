const A = require('./astronomy.js');
const obs = new A.Observer(45.69, 9.67, 0);
const f = t => t ? new Date(Math.round(t.date.getTime() / 60000) * 60000).toLocaleTimeString('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' }) : '—';
const compass = az => ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round(az / 22.5) % 16];
const day = (iso) => A.MakeTime(new Date(iso));
const mid8 = day('2026-12-07T23:00:00Z'), mid7 = day('2026-12-06T23:00:00Z');
const alt = (s, dir, a) => A.SearchAltitude(A.Body.Sun, obs, dir, s, 1, a);
const rise = s => A.SearchRiseSet(A.Body.Sun, obs, +1, s, 1), set = s => A.SearchRiseSet(A.Body.Sun, obs, -1, s, 1);
const hz = (b, t) => { const e = A.Equator(b, t, obs, true, true); return A.Horizon(t, obs, e.ra, e.dec, 'normal'); };
const sr = rise(mid8), ss = set(mid8), sr7 = rise(mid7), ss7 = set(mid7);
const noon = A.SearchHourAngle(A.Body.Sun, obs, 0, mid8);
const len = (a, b) => (b.ut - a.ut) * 24 * 60;
console.log({
  astro_dawn: f(alt(mid8, +1, -18)), naut_dawn: f(alt(mid8, +1, -12)), civil_dawn: f(alt(mid8, +1, -6)),
  blue_morning: `${f(alt(mid8, +1, -6))}–${f(alt(mid8, +1, -4))}`, sunrise: f(sr), sunrise_az: compass(hz('Sun', sr).azimuth) + ' ' + hz('Sun', sr).azimuth.toFixed(0),
  golden_morning: `${f(alt(mid8, +1, -4))}–${f(alt(mid8, +1, 6))}`, noon: f(noon.time), noon_alt: noon.hor.altitude.toFixed(0),
  sunset: f(ss), daylight_min: len(sr, ss).toFixed(1), daylight_yesterday_min: len(sr7, ss7).toFixed(1),
  sunrise_shift_s: ((sr.ut - sr7.ut - 1) * 86400).toFixed(0),
  moonrise: f(A.SearchRiseSet(A.Body.Moon, obs, +1, mid8, 1)), moon_lit_at_rise: (A.Illumination(A.Body.Moon, A.SearchRiseSet(A.Body.Moon, obs, +1, mid8, 1)).phase_fraction * 100).toFixed(1),
  moon_elong_deg: A.Elongation(A.Body.Moon, mid8.AddDays(0.33)).elongation.toFixed(1),
});
