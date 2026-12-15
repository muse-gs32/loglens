import test from 'node:test';
import assert from 'node:assert';
import { cluster, severity, normalize, levelOf } from '../src/cluster.js';

test('clusters numbers', () => assert.equal(cluster(['a 1', 'a 2'])[0].count, 2));
test('severity thresholds (back-compat)', () => {
  assert.equal(severity(10), 'critical');
  assert.equal(severity(3), 'warning');
  assert.equal(severity(1), 'info');
});
test('severity weighs error level', () => {
  assert.equal(severity(4, 'error'), 'critical');
  assert.equal(severity(1, 'fatal'), 'warning');
});
test('normalize strips timestamps, IPs, uuids, hex', () => {
  const a = normalize('2026-12-15T21:02:11Z ERROR dial 172.18.0.3:5432 id=550e8400-e29b-41d4-a716-446655440000 ptr=0xdeadbeef');
  const b = normalize('2026-12-15T22:59:59Z ERROR dial 10.0.0.9:5432 id=6ba7b810-9dad-11d1-80b4-00c04fd430c8 ptr=0x1234');
  assert.equal(a, b);
});
test('levelOf detects levels and nginx 5xx', () => {
  assert.equal(levelOf('FATAL giving up'), 'fatal');
  assert.equal(levelOf('WARN retrying'), 'warn');
  assert.equal(levelOf('1.2.3.4 - - "GET / HTTP/2.0" 502 157'), 'error');
  assert.equal(levelOf('plain line'), 'info');
});
test('cluster sorts worst first and keeps sample', () => {
  const cs = cluster(['INFO ok 1', 'INFO ok 2', 'INFO ok 3', 'ERROR boom 1', 'ERROR boom 2', 'ERROR boom 3', 'ERROR boom 4']);
  assert.equal(cs[0].level, 'error');
  assert.equal(cs[0].severity, 'critical');
  assert.match(cs[0].sample, /ERROR boom/);
});
test('cluster ignores blank lines', () => {
  assert.equal(cluster(['', '  ', 'ERROR x'])[0].count, 1);
});
