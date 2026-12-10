const A = require('./astronomy.js');
const P = require(process.argv[2]);
const H = 3600, DAYS = 86400;
const T = ts => A.MakeTime(new Date(ts * 1000));
const U = t => t ? t.date.getTime() / 1000 : null;
const stats = {};
function add(group, key, diff) { const k = `${group}|${key}`; (stats[k] ||= []).push(diff); }
const RISE = { sunrise: +1, sunset: -1 };
const ALT = { civil: -6, nautical: -12, astro: -18, minus4: -4, plus6: 6 };
const angdiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
function sunAltAz(t, obs) { const e = A.Equator(A.Body.Sun, t, obs, true, true); return A.Horizon(t, obs, e.ra, e.dec, null); }
function moonAltAz(t, obs) { const e = A.Equator(A.Body.Moon, t, obs, true, true); return A.Horizon(t, obs, e.ra, e.dec, null); }
for (const loc of P.locs) {
  const obs = new A.Observer(loc.lat, loc.lon, 0), g = loc.name, el = loc.elev;
  for (const d of loc.days) {
    // pair each project event with the same event from AE, searched from 3 h before it
    const find = (key, ts) => {
      if (key === 'solar_noon') return A.SearchHourAngle(A.Body.Sun, obs, 0, T(ts - 6 * H), +1).time;
      if (key in RISE) return A.SearchRiseSet(A.Body.Sun, obs, RISE[key], T(ts - 3 * H), 0.25, el);
      const [band, side] = key.split('_');
      return A.SearchAltitude(A.Body.Sun, obs, side === 'begin' ? +1 : -1, T(ts - 3 * H), 0.25, ALT[band]);
    };
    for (const key of ['solar_noon','sunrise','sunset','civil_begin','civil_end','nautical_begin','nautical_end','astro_begin','astro_end','minus4_begin','minus4_end','plus6_begin','plus6_end']) {
      const ts = d[key];
      if (ts !== null) {
        const a = U(find(key, ts));
        add(g, key, a === null ? Infinity : Math.abs(a - ts));
        if (a !== null && (key === 'sunrise' || key === 'sunset')) {
          const hz = sunAltAz(T(a), obs); add(g, key + ' bearing (deg)', angdiff(hz.azimuth, d[key === 'sunrise' ? 'sunrise_az' : 'sunset_az']));
        }
      } else if (d.solar_noon !== null) {
        // project has no event: does AE find one on the right side of solar noon?
        let a;
        if (key in RISE) a = A.SearchRiseSet(A.Body.Sun, obs, RISE[key], T(d.solar_noon - (RISE[key] > 0 ? 12 * H : 0)), 0.5, el);
        else if (key !== 'solar_noon') { const [band, side] = key.split('_'); a = A.SearchAltitude(A.Body.Sun, obs, side === 'begin' ? +1 : -1, T(d.solar_noon - (side === 'begin' ? 12 * H : 0)), 0.5, ALT[band]); }
        add(g, key + ' (none in project)', a ? Infinity : 0);
      }
    }
    if (d.solar_noon !== null) {
      const ha = A.SearchHourAngle(A.Body.Sun, obs, 0, T(d.solar_noon - 6 * H), +1);
      add(g, 'noon height (deg)', Math.abs(sunAltAz(ha.time, obs).altitude - d.noon_elev));
    }
    const s = sunAltAz(T(d.pos_t), obs), m = moonAltAz(T(d.pos_t), obs);
    add(g, 'sun altitude (deg)', Math.abs(s.altitude - d.sun_alt)); add(g, 'sun azimuth (deg)', angdiff(s.azimuth, d.sun_az));
    add(g, 'moon altitude (deg)', Math.abs(m.altitude - d.moon_alt)); add(g, 'moon azimuth (deg)', angdiff(m.azimuth, d.moon_az));
    // moonrise/moonset: pair project events, then look for AE events the project lacks
    const proj = d.moon.map(([k, ts]) => [k, ts]);
    for (const [k, ts] of proj) {
      const a = U(A.SearchRiseSet(A.Body.Moon, obs, k === 'rise' ? +1 : -1, T(ts - 3 * H), 0.25, el));
      add(g, 'moon' + k, a === null ? Infinity : Math.abs(a - ts));
    }
    for (const [k, dir] of [['rise', +1], ['set', -1]]) {
      let t = T(d.start);
      for (;;) {
        const r = A.SearchRiseSet(A.Body.Moon, obs, dir, t, (d.end - U(t)) / DAYS, el);
        if (!r || U(r) >= d.end) break;
        if (!proj.some(([pk, pts]) => pk === k && Math.abs(pts - U(r)) < 600)) add(g, 'moon' + k + ' (none in project)', Infinity);
        t = r.AddDays(1 / 1440);
      }
    }
  }
}
// global: phases, seasons, eclipses, illumination, distance
let mq = A.SearchMoonQuarter(T(P.phases[0].timestamp - 2 * DAYS));
const QN = ['New Moon','First Quarter','Full Moon','Last Quarter'];
for (const p of P.phases) {
  while (U(mq.time) < p.timestamp - 3 * DAYS) mq = A.NextMoonQuarter(mq);
  add('everywhere', 'moon phase ' + p.name, QN[mq.quarter] === p.name ? Math.abs(U(mq.time) - p.timestamp) : Infinity);
}
for (const [y, s] of Object.entries(P.seasons)) {
  const a = A.Seasons(+y);
  for (const [k, v] of [['march_equinox', a.mar_equinox], ['june_solstice', a.jun_solstice], ['september_equinox', a.sep_equinox], ['december_solstice', a.dec_solstice]])
    add('everywhere', 'equinox/solstice', Math.abs(U(v) - s[k]));
}
let ec = A.SearchLunarEclipse(T(P.eclipses[0].timestamp - 30 * DAYS)); const ecl = [];
while (U(ec.peak) < P.eclipses[P.eclipses.length - 1].timestamp + 30 * DAYS) { if (ec.kind !== 'penumbral') ecl.push(ec); ec = A.NextLunarEclipse(ec.peak); }
for (const e of P.eclipses) {
  const a = ecl.find(x => Math.abs(U(x.peak) - e.timestamp) < DAYS);
  add('everywhere', 'lunar eclipse peak', a ? Math.abs(U(a.peak) - e.timestamp) : Infinity);
  add('everywhere', 'lunar eclipse kind', a && a.kind === e.kind.toLowerCase() ? 0 : Infinity);
}
add('everywhere', 'lunar eclipses (count project/AE)', P.eclipses.length === ecl.length ? 0 : Infinity);
for (const x of P.geo) {
  add('everywhere', 'moon illumination (pct points)', Math.abs(A.Illumination(A.Body.Moon, T(x.t)).phase_fraction * 100 - x.illum));
  add('everywhere', 'moon distance (km)', Math.abs(A.GeoMoon(T(x.t)).Length() * A.KM_PER_AU - x.dist));
}
const out = {};
for (const [k, v] of Object.entries(stats)) {
  const fin = v.filter(Number.isFinite).sort((a, b) => a - b);
  out[k] = { n: v.length, mismatches: v.length - fin.length, median: fin[Math.floor(fin.length / 2)] ?? null, p99: fin[Math.floor(fin.length * 0.99)] ?? null, max: fin[fin.length - 1] ?? null };
}
console.log(JSON.stringify(out));
