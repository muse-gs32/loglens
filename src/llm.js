// Optional LLM enhancement via the Fireworks inference API
// (OpenAI-compatible). Enabled only when FIREWORKS_API_KEY is set in the
// environment; without it LogLens runs fully on the local rule engine.
// The key is read from the environment at call time and never stored.

export const FIREWORKS_BASE_URL = 'https://api.fireworks.ai/inference/v1';
export const DEFAULT_MODEL = 'accounts/fireworks/models/llama-v3p3-70b-instruct';

export function llmConfigured(env = process.env) {
  return Boolean(env.FIREWORKS_API_KEY);
}

export function buildPrompt(analysis) {
  const clusters = analysis.clusters.slice(0, 15)
    .map((c) => `- [${c.severity}/${c.level} x${c.count}] ${c.sample}`)
    .join('\n');
  const hyps = analysis.hypotheses
    .map((h) => `- ${h.title} (${h.confidence}, ${h.occurrences} lines): ${h.hypothesis}`)
    .join('\n') || '- none matched';
  return [
    'You are a senior SRE helping triage a homelab incident.',
    'Given the clustered log patterns and rule-engine hypotheses below, reply in Markdown with:',
    '1. Ranked root-cause assessment (agree/disagree with the rule engine, and why)',
    '2. The next 3 commands to run, in order, and what each result would prove',
    '3. Risks / what not to do yet',
    'Be concrete and brief. Do not invent log lines that are not shown.',
    '',
    `Summary: ${analysis.summary.verdict}`,
    `Lines: ${analysis.summary.totalLines}, levels: ${JSON.stringify(analysis.summary.byLevel)}`,
    '',
    'Top clusters:', clusters,
    '',
    'Rule-engine hypotheses:', hyps,
  ].join('\n');
}

export async function enhanceWithFireworks(analysis, { env = process.env, fetchImpl = fetch, timeoutMs = 30000 } = {}) {
  const apiKey = env.FIREWORKS_API_KEY;
  if (!apiKey) return { status: 'disabled-no-key', text: null };
  const baseUrl = (env.FIREWORKS_BASE_URL || FIREWORKS_BASE_URL).replace(/\/$/, '');
  const model = env.FIREWORKS_MODEL || DEFAULT_MODEL;
  try {
    const res = await fetchImpl(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: buildPrompt(analysis) }],
        temperature: 0.2,
        max_tokens: 900,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return { status: 'error', text: null, detail: `Fireworks API HTTP ${res.status}` };
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) return { status: 'error', text: null, detail: 'Empty completion from Fireworks API' };
    return { status: 'ok', text, model };
  } catch (err) {
    return { status: 'error', text: null, detail: String(err?.message ?? err) };
  }
}
