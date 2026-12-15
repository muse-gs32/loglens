import test from 'node:test';
import assert from 'node:assert';
import { analyze } from '../src/analyze.js';
import { toMarkdownReport } from '../src/report.js';
import { SAMPLES } from '../src/samples.js';

test('every sample produces a hypothesis', () => {
  for (const s of SAMPLES) {
    const a = analyze(s.text);
    assert.ok(a.hypotheses.length >= 1, `${s.id} should match a rule`);
    assert.ok(a.summary.totalLines > 5);
  }
});
test('docker sample -> connection refused on top', () => {
  const a = analyze(SAMPLES.find((s) => s.id === 'docker-db').text);
  assert.equal(a.hypotheses[0].id, 'conn-refused');
  assert.equal(a.hypotheses[0].confidence, 'high');
  assert.ok(a.hypotheses[0].fixes.length >= 3);
});
test('disk sample -> disk-full on top', () => {
  const a = analyze(SAMPLES.find((s) => s.id === 'disk-full').text);
  assert.equal(a.hypotheses[0].id, 'disk-full');
});
test('oom sample -> oom hypothesis present', () => {
  const a = analyze(SAMPLES.find((s) => s.id === 'oom-systemd').text);
  assert.ok(a.hypotheses.some((h) => h.id === 'oom'));
});
test('empty input is handled', () => {
  const a = analyze('');
  assert.equal(a.summary.totalLines, 0);
  assert.match(a.summary.verdict, /No log lines/);
});
test('unknown logs still cluster with a verdict', () => {
  const a = analyze('something odd happened\nsomething odd happened\n');
  assert.equal(a.hypotheses.length, 0);
  assert.match(a.summary.verdict, /No known failure signature/);
});
test('markdown report contains verdict, fixes, cluster table', () => {
  const a = analyze(SAMPLES[0].text);
  const md = toMarkdownReport(a, { generatedAt: new Date('2026-12-15T00:00:00Z') });
  assert.match(md, /# LogLens incident report/);
  assert.match(md, /Connection refused/);
  assert.match(md, /```bash/);
  assert.match(md, /\| Severity \| Level \| Count \| Pattern \|/);
});
test('report includes LLM section only when provided', () => {
  const a = analyze(SAMPLES[0].text);
  assert.doesNotMatch(toMarkdownReport(a), /LLM analysis/);
  assert.match(toMarkdownReport(a, { llmText: 'LLM says hi' }), /LLM analysis \(Fireworks\)[\s\S]*LLM says hi/);
});
