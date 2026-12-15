// Log line normalization + clustering. Zero dependencies.

const REPLACEMENTS = [
  [/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?/g, '<ts>'],
  [/\d{4}\/\d{2}\/\d{2}/g, '<date>'],
  [/\b\d{1,2}\/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\/\d{4}(?::\d{2}:\d{2}:\d{2})?/g, '<ts>'],
  [/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}\b/g, '<ts>'],
  [/\b\d{2}:\d{2}:\d{2}(?:\.\d+)?\b/g, '<time>'],
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<uuid>'],
  [/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, '<ip>'],
  [/0x[0-9a-f]+\b/gi, '<hex>'],
  [/\b[0-9a-f]{16,}\b/gi, '<hash>'],
  [/\b\d+(?:\.\d+)?(?:ms|s|m|h|KB|MB|GB|TB|%)?\b/g, '#'],
];

export function normalize(line) {
  let out = String(line).trim();
  for (const [re, sub] of REPLACEMENTS) out = out.replace(re, sub);
  return out.replace(/\s+/g, ' ').slice(0, 200);
}

const LEVEL_PATTERNS = [
  ['fatal', /\b(FATAL|PANIC|CRITICAL|EMERG|ALERT)\b/i],
  ['error', /\b(ERROR|ERR|FAILED|FAILURE|EXCEPTION|TRACEBACK)\b/i],
  ['warn', /\b(WARN|WARNING|DEPRECATED)\b/i],
  ['info', /\b(INFO|NOTICE)\b/i],
  ['debug', /\b(DEBUG|TRACE)\b/i],
];

export function levelOf(line) {
  for (const [level, re] of LEVEL_PATTERNS) if (re.test(line)) return level;
  if (/\b5\d\d\b/.test(line) && /"(?:GET|POST|PUT|DELETE|HEAD|PATCH)\s/.test(line)) return 'error';
  return 'info';
}

const LEVEL_WEIGHT = { fatal: 5, error: 3, warn: 1.5, info: 1, debug: 0.5 };

export function severityScore(count, level = 'info') {
  return count * (LEVEL_WEIGHT[level] ?? 1);
}

export function severity(count, level = 'info') {
  const score = severityScore(count, level);
  if (score >= 10) return 'critical';
  if (score >= 3) return 'warning';
  return 'info';
}

/** Cluster raw log lines into normalized patterns, worst first. */
export function cluster(lines) {
  const map = new Map();
  lines.forEach((raw, i) => {
    const line = String(raw).trim();
    if (!line) return;
    const pattern = normalize(line);
    const level = levelOf(line);
    let entry = map.get(pattern);
    if (!entry) {
      entry = { pattern, count: 0, level, sample: line, firstLine: i + 1, lastLine: i + 1 };
      map.set(pattern, entry);
    }
    entry.count += 1;
    entry.lastLine = i + 1;
    if (LEVEL_WEIGHT[level] > LEVEL_WEIGHT[entry.level]) entry.level = level;
  });
  return [...map.values()]
    .map((e) => ({ ...e, severity: severity(e.count, e.level), score: severityScore(e.count, e.level) }))
    .sort((a, b) => b.score - a.score || b.count - a.count);
}
