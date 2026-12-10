const A = require('./astronomy.js');
const R = require(process.argv[2]);
const T = s => A.MakeTime(new Date(s * 1000)), U = t => t ? Math.round(t.date.getTime() / 1000) : null;
const ALT = { civil_begin: [-6, +1], civil_end: [-6, -1], nautical_begin: [-12, +1], nautical_end: [-12, -1], astro_begin: [-18, +1], astro_end: [-18, -1] };
const rows = []; const tally = {};
const mark = (g, ok) => { (tally[g] ||= { n: 0, oldOk: 0, aeOk: 0 }); tally[g].n++; return ok; };
for (const c of R.cases) {
  const obs = new A.Observer(c.lat, c.lon, 0), s = T(c.start);
  let ae;
  if (c.event === 'sunrise') ae = U(A.SearchRiseSet('Sun', obs, +1, s, 1));
  else if (c.event === 'sunset') ae = U(A.SearchRiseSet('Sun', obs, -1, s, 1));
  else if (c.event === 'solar_noon') ae = U(A.SearchHourAngle('Sun', obs, 0, s).time);
  else if (c.event === 'daylength') {
    const r = A.SearchRiseSet('Sun', obs, +1, s, 1), st = A.SearchRiseSet('Sun', obs, -1, s, 1);
    ae = r && st ? Math.round((st.ut - r.ut) * 86400) : (A.Horizon(T(c.start + 43200), obs, A.Equator('Sun', T(c.start + 43200), obs, true, true).ra, A.Equator('Sun', T(c.start + 43200), obs, true, true).dec, 'normal').altitude > 0 ? 86400 : 0);
  } else { const [a, d] = ALT[c.event]; ae = U(A.SearchAltitude('Sun', obs, d, s, 1, a)); }
  if (ae !== null && ae >= c.end && c.event !== 'daylength') ae = null;
  const ok = v => (c.expected === null ? v === null : v !== null && Math.abs(v - c.expected) <= c.tol);
  const g = c.group; mark(g); if (ok(c.old)) tally[g].oldOk++; if (ok(ae)) tally[g].aeOk++;
  if (!ok(c.old) || !ok(ae)) rows.push(`${g} | ${c.place} ${c.date} ${c.field}: ref ${c.expected} old Δ${c.old === null || c.expected === null ? c.old + '' : c.old - c.expected}s AE Δ${ae === null || c.expected === null ? ae + '' : ae - c.expected}s`);
}
for (const s of R.seasons) {
  const a = A.Seasons(s.year), map = { march_equinox: a.mar_equinox, june_solstice: a.jun_solstice, september_equinox: a.sep_equinox, december_solstice: a.dec_solstice };
  const ae = U(map[s.event]); const g = 'equinox/solstice (USNO, minute)'; mark(g);
  if (Math.abs(s.old - s.expected) <= 60) tally[g].oldOk++; if (Math.abs(ae - s.expected) <= 60) tally[g].aeOk++;
}
let mq = A.SearchMoonQuarter(T(R.phases[0].expected - 4 * 86400));
for (const p of R.phases) {
  while (U(mq.time) < p.expected - 3 * 86400) mq = A.NextMoonQuarter(mq);
  const ae = U(mq.time); const g = 'moon phases 2026 (USNO, minute)'; mark(g);
  if (Math.abs(p.old - p.expected) <= 60) tally[g].oldOk++; if (Math.abs(ae - p.expected) <= 60) tally[g].aeOk++;
  const rOld = Math.round(p.old / 60) * 60 === p.expected, rAe = Math.round(ae / 60) * 60 === p.expected;
  (tally['moon phases: same minute as USNO'] ||= { n: 0, oldOk: 0, aeOk: 0 }); tally['moon phases: same minute as USNO'].n++;
  if (rOld) tally['moon phases: same minute as USNO'].oldOk++; if (rAe) tally['moon phases: same minute as USNO'].aeOk++;
}
for (const m of R.moon) {
  const obs = new A.Observer(m.lat, m.lon, 0); const evs = [];
  for (const [k, dir] of [['rise', +1], ['set', -1]]) { const r = A.SearchRiseSet('Moon', obs, dir, T(m.start), 1); if (r && U(r) < m.start + 86400) evs.push([k, U(r)]); }
  evs.sort((a, b) => a[1] - b[1]);
  const ok = got => got.length === m.expected.length && got.every((e, i) => e[0] === m.expected[i][0] && Math.abs(e[1] - m.expected[i][1]) <= 30);
  const g = 'moonrise/moonset (USNO, 30 s)'; mark(g); if (ok(m.old)) tally[g].oldOk++; if (ok(evs)) tally[g].aeOk++;
  if (!ok(evs) || !ok(m.old)) rows.push(`${g} | ${m.label}: ref ${JSON.stringify(m.expected)} old ${JSON.stringify(m.old)} AE ${JSON.stringify(evs)}`);
}
console.log('group'.padEnd(40), 'cases', 'old pass', 'AE pass');
for (const [g, t] of Object.entries(tally)) console.log(g.padEnd(40), String(t.n).padStart(5), String(t.oldOk).padStart(8), String(t.aeOk).padStart(7));
console.log('\nFailures (either engine):'); rows.forEach(r => console.log(' ', r));
