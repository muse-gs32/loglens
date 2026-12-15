import test from 'node:test';
import assert from 'node:assert';
import { createApp } from '../src/server.js';
import { SAMPLES } from '../src/samples.js';

async function withServer(fn) {
  const server = createApp({}); // no FIREWORKS_API_KEY -> rule engine only
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { server.close(); }
}

test('health + UI + samples endpoints', async () => {
  await withServer(async (base) => {
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.deepEqual(health, { ok: true, app: 'loglens', llmConfigured: false });
    const html = await (await fetch(`${base}/`)).text();
    assert.match(html, /LogLens/);
    const { samples } = await (await fetch(`${base}/api/samples`)).json();
    assert.equal(samples.length, SAMPLES.length);
  });
});
test('POST /api/analyze returns clusters, hypotheses, report; LLM disabled without key', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/analyze`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: SAMPLES[1].text }),
    });
    assert.equal(res.status, 200);
    const d = await res.json();
    assert.equal(d.hypotheses[0].id, 'disk-full');
    assert.equal(d.llm.status, 'disabled-no-key');
    assert.match(d.report, /Disk full/);
    assert.ok(d.clusters.length > 0);
  });
});
test('unknown route 404s', async () => {
  await withServer(async (base) => {
    assert.equal((await fetch(`${base}/nope`)).status, 404);
  });
});
