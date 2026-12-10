const A = require('./astronomy.js'); const fs = require('fs'); const path = require('path');
const dir = process.argv[2]; let same = 0, off1 = 0, off2 = 0, more = 0; const rows = [];
const localDate = (ts, tz) => new Date(ts * 1000).toLocaleDateString('en-CA', { timeZone: tz });
const localSecs = (ts, tz) => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ts * 1000)); const g = t => +p.find(x => x.type === t).value; return g('hour') * 3600 + g('minute') * 60 + g('second'); };
for (const f of fs.readdirSync(dir)) {
  const ics = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n /g, '');
  const tz = (ics.match(/X-WR-TIMEZONE:(.+)/) || [])[1]?.trim(); const m = ics.match(/UID:[a-z-]+-\d{8}-(-?[\d.]+)-(-?[\d.]+)@/); if (!tz || !m) continue;
  const lat = +m[1], lon = +m[2]; if (Math.abs(lat) > 60) continue;           // extremes are only defined where the sun rises and sets daily
  const obs = new A.Observer(lat, lon, 0);
  const facts = {}; for (const k of ['sunrise-earliest', 'sunrise-latest', 'sunset-earliest', 'sunset-latest']) { const r = ics.match(new RegExp(`UID:${k}-(\\d{8})`)); if (r) facts[k] = r[1].replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3'); }
  if (!Object.keys(facts).length) continue;
  // daily sunrise/sunset local clock times over the recorded window, DST removed (standard offset) as the old project did with the noon offset
  const days = []; const start = Date.UTC(2026, 0, 1) / 1000;
  for (let i = -40; i < 440; i++) {
    const noonUtc = start + i * 86400 + 43200 - lon * 240;      // mean solar noon
    const t = A.MakeTime(new Date(noonUtc * 1000));
    const r = A.SearchRiseSet('Sun', obs, +1, t.AddDays(-0.5), 0.5), s = A.SearchRiseSet('Sun', obs, -1, t, 0.5);
    if (!r || !s) continue;
    const off = (ts) => -new Date(new Date(ts * 1000).toLocaleString('en-US', { timeZone: tz })).getTimezoneOffset(); // unused
    days.push({ date: localDate(noonUtc, tz), rise: localSecs(r.date / 1000, tz), set: localSecs(s.date / 1000, tz), riseUtc: r.date / 1000, setUtc: s.date / 1000, noonUtc });
  }
  for (const [k, date] of Object.entries(facts)) {
    const near = days.filter(d => Math.abs(new Date(d.date) - new Date(date)) <= 60 * 86400);
    // clock time without DST: use the offset at that date's noon minus DST shift — approximate by comparing UTC times relative to mean noon
    const val = d => (k.startsWith('sunrise') ? d.riseUtc : d.setUtc) - d.noonUtc;
    const pick = k.endsWith('earliest') ? near.reduce((a, b) => (val(b) < val(a) ? b : a)) : near.reduce((a, b) => (val(b) > val(a) ? b : a));
    const diff = Math.round((new Date(pick.date) - new Date(date)) / 86400000);
    if (diff === 0) same++; else if (Math.abs(diff) === 1) off1++; else if (Math.abs(diff) === 2) off2++; else more++;
    if (diff !== 0) rows.push(`${f.replace('full-', '')} ${k}: old ${date}, AE ${pick.date} (${diff > 0 ? '+' : ''}${diff} d)`);
  }
}
console.log(`earliest/latest sunrise/sunset dates: same ${same}, ±1 day ${off1}, ±2 days ${off2}, more ${more}`); rows.forEach(r => console.log(' ', r));
