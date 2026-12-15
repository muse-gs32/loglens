import test from 'node:test';
import assert from 'node:assert';
import { analyze } from '../src/analyze.js';
import { enhanceWithFireworks, llmConfigured, buildPrompt, FIREWORKS_BASE_URL } from '../src/llm.js';
import { SAMPLES } from '../src/samples.js';

const analysis = analyze(SAMPLES[0].text);

test('no key -> disabled, no network call', async () => {
  let called = false;
  const r = await enhanceWithFireworks(analysis, { env: {}, fetchImpl: async () => { called = true; } });
  assert.equal(r.status, 'disabled-no-key');
  assert.equal(called, false);
  assert.equal(llmConfigured({}), false);
  assert.equal(llmConfigured({ FIREWORKS_API_KEY: 'x' }), true);
});
test('with key -> posts to Fireworks OpenAI-compatible endpoint with bearer auth', async () => {
  let seen;
  const fetchImpl = async (url, opts) => {
    seen = { url, opts };
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Root cause: db down.' } }] }) };
  };
  const r = await enhanceWithFireworks(analysis, { env: { FIREWORKS_API_KEY: 'test-key' }, fetchImpl });
  assert.equal(r.status, 'ok');
  assert.equal(r.text, 'Root cause: db down.');
  assert.equal(seen.url, `${FIREWORKS_BASE_URL}/chat/completions`);
  assert.equal(seen.opts.headers.Authorization, 'Bearer test-key');
  const body = JSON.parse(seen.opts.body);
  assert.match(body.model, /fireworks/);
  assert.match(body.messages[0].content, /Connection refused/);
});
test('API error -> graceful error status, rule results unaffected', async () => {
  const r = await enhanceWithFireworks(analysis, {
    env: { FIREWORKS_API_KEY: 'bad' },
    fetchImpl: async () => ({ ok: false, status: 401 }),
  });
  assert.equal(r.status, 'error');
  assert.match(r.detail, /401/);
});
test('prompt grounds the model in clusters and hypotheses', () => {
  const p = buildPrompt(analysis);
  assert.match(p, /Top clusters:/);
  assert.match(p, /Do not invent log lines/);
});
