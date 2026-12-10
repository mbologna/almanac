const A = require('./astronomy.js');
const fs = require('fs');
const g = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(x => Number(x) / 1000).sort((a, b) => a - b);
let mq = A.SearchMoonQuarter(A.MakeTime(new Date((g[0] - 3 * 86400) * 1000)));
let exactRound = 0, diffs = [], signed = [];
for (const t of g) {
  while (mq.time.date.getTime() / 1000 < t - 3 * 86400) mq = A.NextMoonQuarter(mq);
  const ae = mq.time.date.getTime() / 1000;
  if (Math.round(ae / 60) * 60 === t) exactRound++;
  signed.push(t - ae);
  mq = A.NextMoonQuarter(mq);
}
signed.sort((a, b) => a - b);
console.log(`AE rounded to nearest minute == Google: ${exactRound}/${g.length}; Google - AE (s): min ${signed[0].toFixed(0)} median ${signed[signed.length >> 1].toFixed(0)} max ${signed[signed.length - 1].toFixed(0)}`);
