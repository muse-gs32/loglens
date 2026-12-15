import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { analyze } from './analyze.js';
import { toMarkdownReport } from './report.js';
import { enhanceWithFireworks, llmConfigured } from './llm.js';
import { SAMPLES } from './samples.js';

const here = dirname(fileURLToPath(import.meta.url));
const indexHtml = join(here, '..', 'public', 'index.html');
const MAX_BODY = 2 * 1024 * 1024;

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

export function createApp(env = process.env) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(await readFile(indexHtml, 'utf8'));
      }
      if (req.method === 'GET' && url.pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, app: 'loglens', llmConfigured: llmConfigured(env) });
      }
      if (req.method === 'GET' && url.pathname === '/api/samples') {
        return sendJson(res, 200, { samples: SAMPLES });
      }
      if (req.method === 'POST' && url.pathname === '/api/analyze') {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > MAX_BODY) return sendJson(res, 413, { error: 'Log too large (2 MB max)' });
        }
        const { text = '', useLlm = true } = JSON.parse(body || '{}');
        const analysis = analyze(text);
        const llm = useLlm
          ? await enhanceWithFireworks(analysis, { env })
          : { status: 'skipped', text: null };
        const report = toMarkdownReport(analysis, { llmText: llm.text });
        return sendJson(res, 200, { ...analysis, llm, report });
      }
      return sendJson(res, 404, { error: 'not found' });
    } catch (err) {
      return sendJson(res, 500, { error: String(err?.message ?? err) });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8790);
  createApp().listen(port, () => {
    console.log(`LogLens listening on http://localhost:${port} (LLM ${llmConfigured() ? 'configured via Fireworks' : 'off — local rule engine only'})`);
  });
}
