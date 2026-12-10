const A = require('./astronomy.js');
const fs = require('fs');
const g = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(x => Number(x) / 1000).sort((a, b) => a - b);
function run(label) {
  let mq = A.SearchMoonQuarter(A.MakeTime(new Date((g[0] - 3 * 86400) * 1000)));
  let ok = 0; const s = [];
  for (const t of g) {
    while (mq.time.date.getTime() / 1000 < t - 3 * 86400) mq = A.NextMoonQuarter(mq);
    const ae = mq.time.date.getTime() / 1000;
    if (Math.round(ae / 60) * 60 === t) ok++;
    s.push(t - ae); mq = A.NextMoonQuarter(mq);
  }
  s.sort((a, b) => a - b);
  const ss = A.Seasons(2026);
  console.log(`${label.padEnd(34)} dT(2026)=${(A.MakeTime(new Date(Date.UTC(2026,6,1))).tt - A.MakeTime(new Date(Date.UTC(2026,6,1))).ut) * 86400 | 0}s  Google==AE: ${ok}/${g.length}  Google-AE median ${s[s.length >> 1].toFixed(0)}s  Dec solstice ${ss.dec_solstice.date.toISOString()}`);
}
run('default');
if (A.DeltaT_JplHorizons) { A.SetDeltaTFunction(A.DeltaT_JplHorizons); run('DeltaT_JplHorizons'); }
// IERS-observed ΔT: 69.2 s in 2025-2026, ~69.4 s 2027
A.SetDeltaTFunction(ut => 69.2); run('constant 69.2 s (IERS observed)');
