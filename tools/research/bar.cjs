const A = require('./astronomy.js');
const obs = new A.Observer(45.69, 9.67, 0);
const PH = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'];
const phaseEmoji = t => PH[Math.round(A.MoonPhase(t) / 45) % 8];
const alt = (b, t) => { const e = A.Equator(b, t, obs, true, true); return A.Horizon(t, obs, e.ra, e.dec, 'normal').altitude; };
for (const [label, iso] of [['Dec 8 (new moon)', '2026-12-07T23:00:00Z'], ['Dec 17 (first quarter)', '2026-12-16T23:00:00Z'], ['Dec 24 (full moon)', '2026-12-23T23:00:00Z'], ['Dec 31 (waning gibbous)', '2026-12-30T23:00:00Z'], ['Jun 21 (summer solstice)', '2026-06-20T22:00:00Z']]) {
  const start = new Date(iso).getTime(); let old = '', neu = '';
  for (let c = 0; c < 12; c++) {
    let sun = 0, moon = 0, lit = 0, samples = 24;
    for (let k = 0; k < samples; k++) {
      const t = A.MakeTime(new Date(start + (c * 120 + (k + 0.5) * 5) * 60000));
      if (alt('Sun', t) > -0.833) sun++;
      else if (alt('Moon', t) > 0) { moon++; lit += A.Illumination('Moon', t).phase_fraction; }
    }
    const day = sun * 2 >= samples; old += day ? '🟨' : '🟦';
    const t = A.MakeTime(new Date(start + (c * 120 + 60) * 60000));
    neu += day ? '🟨' : (moon * 2 >= samples && lit / moon >= 0.2 ? phaseEmoji(t) : '🟦');
  }
  console.log(label.padEnd(26), 'old', old, ' new', neu);
}
