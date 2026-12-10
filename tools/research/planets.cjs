const A = require('./astronomy.js');
const obs = new A.Observer(45.69, 9.67, 0);
const f = d => new Date(Math.round(d / 60000) * 60000).toLocaleTimeString('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
const compass = az => ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round(az / 22.5) % 16];
const start = new Date('2026-12-08T15:00:00Z'), end = new Date('2026-12-09T08:00:00Z');
const hz = (b, t) => { const e = A.Equator(b, t, obs, true, true); return A.Horizon(t, obs, e.ra, e.dec, 'normal'); };
for (const b of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) {
  const mag = A.Illumination(b, A.MakeTime(start)).mag;
  const minAlt = mag <= -1 ? 5 : 10;               // brilliant planets show lower in the haze
  const sunMax = mag <= -3 ? -3 : mag <= -1 ? -4 : mag <= 1 ? -6 : -8;   // how dark the sky must be
  let first = null, last = null, best = null;
  for (let t = start.getTime(); t <= end.getTime(); t += 60000) {
    const T = A.MakeTime(new Date(t)), p = hz(b, T), s = hz('Sun', T);
    if (p.altitude >= minAlt && s.altitude <= sunMax) { first ??= t; last = t; if (!best || p.altitude > best.alt) best = { t, alt: p.altitude, az: p.azimuth }; }
  }
  console.log(b.padEnd(8), `mag ${mag.toFixed(1)}`, first ? `visible ${f(first)}–${f(last)}, highest ${best.alt.toFixed(0)}° ${compass(best.az)} at ${f(best.t)}` : 'not visible');
}
