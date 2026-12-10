const A = require('./astronomy.js'); const fs = require('fs'); const path = require('path');
const dir = process.argv[2];
const H = 3600, T = s => A.MakeTime(new Date(s * 1000)), U = t => t ? t.date.getTime() / 1000 : null;
const parse = s => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(9, 11), +s.slice(11, 13), +s.slice(13, 15)) / 1000;
// [start boundary, end boundary]: altitude and direction (+1 rising, -1 setting); 'rs' = sunrise/sunset rule
const KINDS = {
  'morning-astronomical-twilight': [[-18, +1], [-12, +1]], 'morning-nautical-twilight': [[-12, +1], [-6, +1]],
  'morning-civil-twilight': [[-6, +1], ['rs', +1]], 'daylight': [['rs', +1], ['rs', -1]],
  'evening-civil-twilight': [['rs', -1], [-6, -1]], 'evening-nautical-twilight': [[-6, -1], [-12, -1]],
  'evening-astronomical-twilight': [[-12, -1], [-18, -1]], 'night': [['rs', -1], ['rs', +1]],
};
const total = { n: 0, polarSub: 0, disagree: 0 }, perPlace = [], hist = [0, 0, 0, 0, 0]; // ≤2s ≤10s ≤30s ≤60s >60s
for (const f of fs.readdirSync(dir)) {
  const ics = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n /g, '');
  const m = ics.match(/@sun-calendar/) && ics.match(/UID:[a-z-]+-\d{8}-(-?[\d.]+)-(-?[\d.]+)@/); if (!m) continue;
  const obs = new A.Observer(+m[1], +m[2], 0); let worst = 0, n = 0, bad = 0, sub = 0;
  for (const ev of ics.split('BEGIN:VEVENT').slice(1)) {
    const kind = (ev.match(/UID:([a-z-]+?)-\d{8}/) || [])[1]; if (!KINDS[kind]) continue;
    const s = (ev.match(/DTSTART:(\d{8}T\d{6}Z)/) || [])[1], e = (ev.match(/DTEND:(\d{8}T\d{6}Z)/) || [])[1]; if (!s || !e) continue;
    for (const [[alt, dir], t] of [[KINDS[kind][0], parse(s)], [KINDS[kind][1], parse(e)]]) {
      n++; total.n++;
      const from = T(t - 3 * H);
      const r = alt === 'rs' ? A.SearchRiseSet('Sun', obs, dir, from, 0.25) : A.SearchAltitude('Sun', obs, dir, from, 0.25, alt);
      if (r) { const d = Math.abs(U(r) - t); worst = Math.max(worst, d); hist[d <= 2 ? 0 : d <= 10 ? 1 : d <= 30 ? 2 : d <= 60 ? 3 : 4]++; if (d > 60) { bad++; total.disagree++; } continue; }
      // No crossing near: the old feed used solar noon or midnight as the bound (polar day/night). Check that.
      const ha0 = U(A.SearchHourAngle('Sun', obs, 0, T(t - 13 * H)).time), ha12 = U(A.SearchHourAngle('Sun', obs, 12, T(t - 13 * H)).time);
      const nearTurn = [ha0, ha12, ha0 + 86400, ha12 + 86400].some(x => Math.abs(x - t) <= 120);
      if (nearTurn) { sub++; total.polarSub++; } else { bad++; total.disagree++; }
    }
  }
  perPlace.push([f.replace('full-', ''), n, worst, sub, bad]);
}
perPlace.sort((a, b) => b[2] - a[2]);
console.log(`boundaries: ${total.n}; within 2 s: ${hist[0]}, 2–10 s: ${hist[1]}, 10–30 s: ${hist[2]}, 30–60 s: ${hist[3]}, over 60 s: ${hist[4]}`);
console.log(`polar bounds at solar noon/midnight, confirmed: ${total.polarSub}; disagreements (>60 s or missing): ${total.disagree}`);
console.log('place'.padEnd(22), 'bounds', 'worst(s)', 'polarSub', 'disagree');
for (const p of perPlace) console.log(p[0].padEnd(22), String(p[1]).padStart(6), String(Math.round(p[2])).padStart(8), String(p[3]).padStart(8), String(p[4]).padStart(8));
