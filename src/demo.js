import { analyze } from './analyze.js';
import { SAMPLES } from './samples.js';

for (const s of SAMPLES) {
  const a = analyze(s.text);
  console.log(`\n== ${s.name} ==`);
  console.log(a.summary.verdict);
  for (const c of a.clusters.slice(0, 3)) console.log(`  [${c.severity}] x${c.count} ${c.pattern.slice(0, 90)}`);
}
