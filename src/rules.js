// Local rule engine: known homelab failure signatures -> root-cause
// hypothesis + concrete fix/verify commands. This is the always-on
// fallback when no LLM key is configured, and the grounding layer the
// LLM reasons over when one is.

export const RULES = [
  {
    id: 'disk-full', title: 'Disk full / no space left on device',
    match: /no space left on device|disk full|filesystem.*100%|write failed.*space/i,
    hypothesis: 'A filesystem filled up (logs, Docker images/volumes, or backups are the usual homelab culprits), so writes are failing and services crash-loop.',
    fixes: ['df -h', 'du -xhd1 /var 2>/dev/null | sort -h | tail', 'docker system df', 'journalctl --disk-usage'],
    verify: ['df -h / /var', 'docker system prune -f   # only after checking what it removes'],
  },
  {
    id: 'oom', title: 'Out of memory (OOM killer)',
    match: /out of memory|oom-kill|killed process|memory cgroup out of memory|cannot allocate memory/i,
    hypothesis: 'The kernel OOM killer terminated a process; the host or container memory limit is too small for the workload, or a service leaks memory.',
    fixes: ['free -h', 'dmesg -T | grep -i -E "oom|killed process" | tail', 'docker stats --no-stream', 'systemctl status <service>'],
    verify: ['grep -i mem /proc/meminfo | head', '# raise the container limit or add swap, then watch RSS over time'],
  },
  {
    id: 'conn-refused', title: 'Connection refused to a dependency',
    match: /connection refused|connect\(\) failed \(111|ECONNREFUSED/i,
    hypothesis: 'The client reached the host but nothing is listening on that port: the dependency is down, crashed, or bound to a different interface/port than configured.',
    fixes: ['ss -tlnp | grep <port>', 'systemctl status <dependency>', 'docker ps -a', 'curl -v http://127.0.0.1:<port>/'],
    verify: ['journalctl -u <dependency> -n 100 --no-pager'],
  },
  {
    id: 'timeout', title: 'Upstream / dependency timeouts',
    match: /timed out|timeout|deadline exceeded|ETIMEDOUT|upstream.*too slow/i,
    hypothesis: 'A dependency answers too slowly or not at all: overloaded host, slow disk, DNS stalls, or a saturated connection pool.',
    fixes: ['uptime', 'iostat -xz 1 3', 'time curl -s -o /dev/null -w "%{time_total}\\n" http://127.0.0.1:<port>/', 'ss -s'],
    verify: ['journalctl -u <service> --since "-30 min" | tail -50'],
  },
  {
    id: 'port-in-use', title: 'Port already in use',
    match: /address already in use|EADDRINUSE|bind.*failed.*98/i,
    hypothesis: 'Another process (often a stale instance or a second compose stack) already owns the port, so the service cannot bind.',
    fixes: ['ss -tlnp | grep <port>', 'docker ps --format "{{.Names}} {{.Ports}}"', 'systemctl status <service>'],
    verify: ['# stop the stale owner or move this service to a free port, then restart'],
  },
  {
    id: 'permission', title: 'Permission denied',
    match: /permission denied|operation not permitted|EACCES|access denied for user/i,
    hypothesis: 'The service user cannot read/write a path it needs — commonly a bind-mount owned by root, wrong uid/gid mapping, or a read-only filesystem.',
    fixes: ['ls -la <path>', 'id <service-user>', 'namei -l <path>', 'docker inspect <container> --format "{{.Config.User}} {{json .Mounts}}"'],
    verify: ['sudo -u <service-user> test -w <path> && echo writable'],
  },
  {
    id: 'cert-expired', title: 'TLS certificate problem',
    match: /certificate has expired|certificate verify failed|SSL.*handshake|tls:.*certificate|self.signed certificate/i,
    hypothesis: 'A TLS certificate expired or is not trusted by the client; automated renewal (certbot / reverse-proxy ACME) likely failed silently.',
    fixes: ['echo | openssl s_client -connect <host>:443 -servername <host> 2>/dev/null | openssl x509 -noout -dates -subject', 'certbot certificates', 'journalctl -u certbot --since "-7 days"'],
    verify: ['curl -vI https://<host>/ 2>&1 | grep -i -E "expire|subject|issuer"'],
  },
  {
    id: 'dns', title: 'DNS resolution failure',
    match: /name or service not known|temporary failure in name resolution|ENOTFOUND|no such host|server misbehaving/i,
    hypothesis: 'Name resolution is broken inside the service/container: wrong resolver, dead Pi-hole/AdGuard, or a container network without DNS.',
    fixes: ['cat /etc/resolv.conf', 'getent hosts <hostname>', 'docker exec <container> cat /etc/resolv.conf', 'systemctl status systemd-resolved'],
    verify: ['dig +short <hostname> @1.1.1.1', 'dig +short <hostname>'],
  },
  {
    id: 'restart-loop', title: 'Service restart loop',
    match: /restarting|restart count|start request repeated too quickly|failed with result|main process exited|exited with code/i,
    hypothesis: 'The service exits immediately on start and the supervisor keeps restarting it; the real error is in the first lines after each start, not the restart messages.',
    fixes: ['systemctl status <service>', 'journalctl -u <service> -n 200 --no-pager', 'docker logs --tail 200 <container>', 'docker inspect <container> --format "{{.State.ExitCode}} {{.State.Error}}"'],
    verify: ['# fix the first fatal line after a start, then: systemctl restart <service>'],
  },
  {
    id: 'nginx-502', title: 'Reverse proxy 502 / upstream unavailable',
    match: /502 bad gateway|no live upstreams|upstream prematurely closed|recv\(\) failed.*upstream/i,
    hypothesis: 'The reverse proxy is up but the backend behind it is down, restarting, or listening on the wrong socket/port.',
    fixes: ['curl -v http://127.0.0.1:<backend-port>/', 'docker ps -a', 'tail -50 /var/log/nginx/error.log', 'nginx -t'],
    verify: ['curl -sI https://<host>/ | head -1'],
  },
  {
    id: 'db-auth', title: 'Database authentication / connection failure',
    match: /password authentication failed|access denied.*database|FATAL:.*role|too many connections|remaining connection slots/i,
    hypothesis: 'The app cannot authenticate to (or has exhausted connections to) the database — rotated password not propagated, or a connection leak.',
    fixes: ['docker exec <db> pg_isready', 'grep -R DATABASE_URL <compose-or-env-file> | sed "s/:.*@/:***@/"', 'docker logs --tail 100 <db>'],
    verify: ['# test the exact credentials from inside the app container/network'],
  },
  {
    id: 'config', title: 'Configuration error',
    match: /invalid configuration|failed to parse|unknown directive|missing required|environment variable.*not set|no such file or directory.*\.ya?ml|\.conf.*no such/i,
    hypothesis: 'The service rejected its config or a required file/env var is missing — often after an edit, image update, or a mount that did not land.',
    fixes: ['<service> --test-config  # or: nginx -t / docker compose config', 'ls -la <config-path>', 'docker compose config | head -50'],
    verify: ['# restore the last known-good config from backup/git, restart, watch first 50 log lines'],
  },
  {
    id: 'io-error', title: 'Disk I/O errors (possible failing drive)',
    match: /I\/O error|input\/output error|blk_update_request|medium error|smart.*fail|read-only file system/i,
    hypothesis: 'The storage layer is returning I/O errors or remounted read-only — treat as a possible failing drive/SD card until proven otherwise; back up first.',
    fixes: ['dmesg -T | grep -i -E "i/o error|ata|sd[a-z]" | tail -30', 'lsblk -f', 'smartctl -a /dev/<disk>'],
    verify: ['# snapshot/backup critical data before any fsck or reboot'],
  },
  {
    id: 'auth-fail', title: 'Repeated authentication failures',
    match: /failed password|authentication failure|invalid user|maximum authentication attempts/i,
    hypothesis: 'Repeated login failures — either a misconfigured client retrying with stale credentials, or password guessing against an exposed service.',
    fixes: ['journalctl -u ssh --since "-1 hour" | grep -i failed | tail', 'lastb | head', 'fail2ban-client status sshd'],
    verify: ['# confirm the source IP is yours; if not, restrict exposure and enable key-only auth'],
  },
];

export function matchRules(clusters) {
  const hits = [];
  for (const rule of RULES) {
    const matched = clusters.filter((c) => rule.match.test(c.pattern) || rule.match.test(c.sample));
    if (!matched.length) continue;
    const occurrences = matched.reduce((n, c) => n + c.count, 0);
    hits.push({
      id: rule.id, title: rule.title, hypothesis: rule.hypothesis,
      fixes: rule.fixes, verify: rule.verify,
      occurrences,
      patterns: matched.map((c) => c.pattern),
      confidence: occurrences >= 10 ? 'high' : occurrences >= 3 ? 'medium' : 'low',
    });
  }
  return hits.sort((a, b) => b.occurrences - a.occurrences);
}
