import { cluster, levelOf } from './cluster.js';
import { matchRules } from './rules.js';

const TS_RE = /\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/;

export function analyze(text) {
  const lines = String(text ?? '').split(/\r?\n/);
  const nonEmpty = lines.filter((l) => l.trim());
  const clusters = cluster(nonEmpty);
  const hypotheses = matchRules(clusters);
  const byLevel = { fatal: 0, error: 0, warn: 0, info: 0, debug: 0 };
  for (const l of nonEmpty) byLevel[levelOf(l)] += 1;
  const stamps = nonEmpty.map((l) => l.match(TS_RE)?.[0]).filter(Boolean).sort();
  const top = hypotheses[0] ?? null;
  return {
    summary: {
      totalLines: nonEmpty.length,
      uniquePatterns: clusters.length,
      byLevel,
      firstTimestamp: stamps[0] ?? null,
      lastTimestamp: stamps[stamps.length - 1] ?? null,
      verdict: top
        ? `Most likely: ${top.title} (${top.occurrences} matching lines, ${top.confidence} confidence).`
        : nonEmpty.length
          ? 'No known failure signature matched. Start from the highest-severity cluster below.'
          : 'No log lines provided.',
    },
    clusters,
    hypotheses,
  };
}
