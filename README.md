# LogLens — Homelab Incident Copilot

Your homelab is down at 21:00 and the logs are 4,000 lines of noise.
LogLens turns that wall of text into an incident brief in seconds:
paste or upload logs → errors are clustered and ranked by severity →
root-cause hypotheses with concrete fix/verify commands → export a
Markdown incident report you can keep or share.

![LogLens UI](docs/ui.png)

## Features

- **Log clustering** — timestamps, IPs, UUIDs, hex, and numbers are
  normalized away, so `connection refused (attempt 1..14)` becomes one
  cluster with a count instead of 14 lines to eyeball.
- **Severity ranking** — clusters are scored by count × level weight
  (fatal > error > warn), worst first.
- **Root-cause hypotheses** — a local rule engine recognizes 14 common
  homelab failure signatures (disk full, OOM kill, connection refused,
  port in use, expired TLS cert, DNS failure, restart loops, nginx 502,
  DB auth/connection exhaustion, config errors, I/O errors, auth
  failures, permission denied, upstream timeouts) and pairs each with
  investigate/fix commands and a verification step.
- **Incident report export** — one click downloads a Markdown report
  (summary, hypotheses, commands, cluster table).
- **One-click sample incidents** — Docker DB outage, disk-full
  crash-loop, nginx 502, systemd OOM loop, built in for demos.
- **Optional LLM enhancement** — when a Fireworks API key is configured,
  the clustered evidence + rule hypotheses are sent to a Fireworks
  open-weight model for a ranked second opinion. Without a key,
  everything above still works fully offline.
- **Zero dependencies** — Node ≥ 18 standard library only; single-page UI.

## Run it

```bash
npm start            # http://localhost:8790  (PORT env to change)
npm test             # 22 tests, node:test
npm run demo         # analyse the 4 built-in samples in the terminal
node src/cli.js /var/log/app.log          # Markdown report to stdout
journalctl -u myservice -n 500 | node src/cli.js -
```

## LLM enhancement (Fireworks)

```bash
export FIREWORKS_API_KEY=...        # never commit this
# optional overrides:
export FIREWORKS_MODEL=accounts/fireworks/models/llama-v3p3-70b-instruct
export FIREWORKS_BASE_URL=https://api.fireworks.ai/inference/v1
npm start
```

The server calls the OpenAI-compatible Fireworks inference API
(`POST /chat/completions`) with a prompt grounded in the clustered
evidence (top clusters + rule hypotheses), and asks the model to rank
root causes, propose the next 3 commands, and flag risks — explicitly
forbidding invented log lines. If the key is missing or the API errors,
LogLens silently falls back to the rule engine and says so in the UI.

### Fireworks Nexus status (honest note)

LogLens is being built for the **Fireworks Ultra-fast Buildathon**
(Indie track). The buildathon requires building with **Fireworks Nexus**
and submitting dashboard proof of use. As of this commit the author's
buildathon application is still under review, so Nexus has **not** been
used yet and no Nexus usage is claimed. The integration point is ready:
the LLM layer above is the Fireworks inference path, and once approved,
the same account will register for Nexus, route the coding agent through
it for further iteration, and add the dashboard proof here before
submission.

## Architecture

```
public/index.html   single-page UI (no build step)
src/cluster.js      normalization, level detection, clustering, severity
src/rules.js        14 failure signatures -> hypothesis + fix/verify commands
src/analyze.js      pipeline: lines -> clusters -> hypotheses -> summary
src/report.js       Markdown incident report
src/llm.js          optional Fireworks inference enhancement (env-keyed)
src/samples.js      4 built-in sample incidents
src/server.js       zero-dep HTTP server + JSON API (/api/analyze)
src/cli.js          terminal report from a file or stdin
test/               node:test suites for all of the above
```

## API

- `GET /api/health` → `{ ok, app, llmConfigured }`
- `GET /api/samples` → built-in sample incidents
- `POST /api/analyze` `{ text, useLlm }` → `{ summary, clusters, hypotheses, llm, report }`

## License

MIT
